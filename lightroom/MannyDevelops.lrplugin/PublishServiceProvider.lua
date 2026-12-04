--[[
  Publish service for mannydevelops.com.

  Each published collection maps to one series on the site (After Dark,
  Steam City, …). Publishing uploads a JPEG to /api/lr/photos, which adds a
  frame after the series' existing ones. Republishing replaces it; removing
  a photo from the collection removes it from the site. Approved comments
  from the site show in Lightroom's Comments panel, and comments typed there
  are posted to the site as the photographer.
]]

local LrDate = import 'LrDate'
local LrDialogs = import 'LrDialogs'
local LrFileUtils = import 'LrFileUtils'
local LrHttp = import 'LrHttp'
local LrTasks = import 'LrTasks'
local LrView = import 'LrView'

local SiteAPI = require 'SiteAPI'

local bind = LrView.bind
local share = LrView.share

local provider = {}

-- ── Export settings ─────────────────────────────────────────────────────

provider.supportsIncrementalPublish = 'only'
provider.canExportVideo = false
provider.allowFileFormats = { 'JPEG' }
provider.allowColorSpaces = { 'sRGB' }
provider.hidePrintResolution = true
-- Metadata is fixed (copyright only, no location) in updateExportSettings.
provider.hideSections = { 'exportLocation', 'fileNaming', 'video', 'metadata' }

provider.exportPresetFields = {
  { key = 'siteUrl', default = 'https://www.mannydevelops.com' },
  -- Only holds a newly typed token until the dialog closes; it's then moved to the keychain.
  { key = 'apiTokenInput', default = '' },
  { key = 'connectionStatus', default = '' },
  -- "slug<TAB>title" lines from the site, for the collection's series menu.
  { key = 'seriesCache', default = '' },
}

--- The site needs JPEGs under its 4.4 MB upload limit, with no location data.
function provider.updateExportSettings(settings)
  settings.LR_format = 'JPEG'
  settings.LR_export_colorSpace = 'sRGB'
  settings.LR_jpeg_quality = math.min(settings.LR_jpeg_quality or 0.85, 0.9)
  settings.LR_jpeg_useLimitSize = false

  local maxEdge = 2560
  settings.LR_size_doConstrain = true
  settings.LR_size_doNotEnlarge = true
  settings.LR_size_resizeType = 'longEdge'
  settings.LR_size_units = 'pixels'
  if not settings.LR_size_maxHeight or settings.LR_size_maxHeight > maxEdge then settings.LR_size_maxHeight = maxEdge end
  if not settings.LR_size_maxWidth or settings.LR_size_maxWidth > maxEdge then settings.LR_size_maxWidth = maxEdge end

  settings.LR_embeddedMetadataOption = 'copyrightOnly'
  settings.LR_minimizeEmbeddedMetadata = true
  settings.LR_removeLocationMetadata = true
  settings.LR_removeFaceMetadata = true
end

-- ── Series list (cached in the publish settings) ────────────────────────

local function cacheSeries(propertyTable, list)
  local lines = {}
  for _, s in ipairs(list) do
    lines[#lines + 1] = s.slug .. '\t' .. s.title
  end
  propertyTable.seriesCache = table.concat(lines, '\n')
end

local function cachedSeries(settings)
  local items = {}
  for line in (settings.seriesCache or ''):gmatch('[^\n]+') do
    local slug, title = line:match('^([^\t]+)\t(.*)$')
    if slug then items[#items + 1] = { value = slug, title = title } end
  end
  return items
end

--- Stores a newly typed token, then checks it by loading the series list.
local function testConnection(propertyTable)
  LrTasks.startAsyncTask(function()
    if propertyTable.apiTokenInput ~= '' then
      SiteAPI.storeToken(propertyTable, propertyTable.apiTokenInput)
      propertyTable.apiTokenInput = ''
    end
    propertyTable.connectionStatus = 'Connecting…'
    local ok, result = LrTasks.pcall(SiteAPI.listSeries, propertyTable)
    if ok then
      cacheSeries(propertyTable, result)
      propertyTable.connectionStatus = string.format('Connected. %d series available.', #result)
    else
      propertyTable.connectionStatus = tostring(result)
    end
  end)
end

-- ── Publish service settings dialog ─────────────────────────────────────

function provider.startDialog(propertyTable)
  propertyTable.apiTokenInput = ''
  LrTasks.startAsyncTask(function()
    if SiteAPI.getToken(propertyTable) then
      propertyTable.connectionStatus = 'A token is saved for this site.'
    else
      propertyTable.connectionStatus = 'Paste the token, then click Test connection.'
    end
  end)
end

function provider.endDialog(propertyTable, why)
  local token = propertyTable.apiTokenInput
  propertyTable.apiTokenInput = ''
  if why == 'ok' and token ~= '' then
    local settings = { siteUrl = propertyTable.siteUrl }
    LrTasks.startAsyncTask(function() SiteAPI.storeToken(settings, token) end)
  end
end

function provider.sectionsForTopOfDialog(f, propertyTable)
  return {
    {
      title = 'mannydevelops.com',
      synopsis = bind 'siteUrl',
      bind_to_object = propertyTable,

      f:row {
        f:static_text { title = 'Site URL:', alignment = 'right', width = share 'labelWidth' },
        f:edit_field { value = bind 'siteUrl', width_in_chars = 34, immediate = true },
      },
      f:row {
        f:static_text { title = 'API token:', alignment = 'right', width = share 'labelWidth' },
        f:password_field { value = bind 'apiTokenInput', width_in_chars = 34, immediate = true },
      },
      f:row {
        f:spacer { width = share 'labelWidth' },
        f:static_text {
          title = 'LR_PUBLISH_TOKEN from the site. It is kept in your keychain; leave blank to keep the saved one.',
          font = '<system/small>',
          width_in_chars = 50,
          height_in_lines = 2,
        },
      },
      f:row {
        f:spacer { width = share 'labelWidth' },
        f:push_button { title = 'Test connection', action = function() testConnection(propertyTable) end },
        f:static_text { title = bind 'connectionStatus', fill_horizontal = 1, width_in_chars = 36 },
      },
      f:row {
        f:spacer { width = share 'labelWidth' },
        f:static_text {
          title = 'Photos are sent as sRGB JPEGs, at most 2560 px on the long edge, with copyright metadata only and no location.',
          font = '<system/small>',
          width_in_chars = 50,
          height_in_lines = 2,
        },
      },
    },
  }
end

-- ── Collections: one per series ─────────────────────────────────────────

function provider.getCollectionBehaviorInfo(publishSettings)
  return {
    defaultCollectionName = 'After Dark',
    defaultCollectionCanBeDeleted = true,
    canAddCollection = true,
    maxCollectionSetDepth = 0,
  }
end

function provider.viewForCollectionSettings(f, publishSettings, info)
  local cs = assert(info.collectionSettings)
  local items = cachedSeries(publishSettings)

  -- New collection: pick the series whose title matches the collection's name.
  if not cs.series or cs.series == '' then
    cs.series = items[1] and items[1].value or ''
    for _, item in ipairs(items) do
      if info.name and item.title:lower() == info.name:lower() then cs.series = item.value end
    end
  end

  local picker
  if #items > 0 then
    picker = f:popup_menu { value = bind 'series', items = items, width_in_chars = 24 }
  else
    picker = f:edit_field { value = bind 'series', width_in_chars = 24, immediate = true }
  end

  return f:group_box {
    title = 'mannydevelops.com',
    size = 'small',
    fill_horizontal = 1,
    bind_to_object = cs,

    f:column {
      spacing = f:control_spacing(),
      f:row {
        f:static_text { title = 'Series:' },
        picker,
      },
      f:static_text {
        title = #items > 0
          and 'New frames are added after the series\' existing ones.'
          or 'Enter the series slug (e.g. after-dark), or use Test connection in the service settings to load the list.',
        font = '<system/small>',
        width_in_chars = 44,
        height_in_lines = 2,
      },
    },
  }
end

local function collectionSeries(publishedCollection)
  local summary = publishedCollection and publishedCollection:getCollectionInfoSummary()
  local cs = summary and summary.collectionSettings
  return cs and cs.series ~= '' and cs.series or nil
end

function provider.goToPublishedCollection(publishSettings, info)
  local series = collectionSeries(info.publishedCollection)
  LrHttp.openUrlInBrowser(SiteAPI.baseUrl(publishSettings) .. (series and ('/work/' .. series) or '/work'))
end

-- ── Publishing ──────────────────────────────────────────────────────────

-- Changes to these fields mark photos as "Modified Photos to Re-Publish".
function provider.metadataThatTriggersRepublish(publishSettings)
  return { default = false, title = true, caption = true, location = true, dateCreated = true }
end

local function nonEmpty(s)
  return s ~= nil and s ~= '' and s or nil
end

local function photoFields(photo, series)
  local title = nonEmpty(photo:getFormattedMetadata('title'))
  local caption = nonEmpty(photo:getFormattedMetadata('caption'))
  local placeParts = {}
  for _, key in ipairs({ 'city', 'country' }) do
    local v = nonEmpty(photo:getFormattedMetadata(key))
    if v then placeParts[#placeParts + 1] = v end
  end
  local year
  local t = photo:getRawMetadata('dateTimeOriginal') or photo:getRawMetadata('dateTime')
  if t then year = LrDate.timeToUserFormat(t, '%Y') end
  return {
    series = series,
    alt = title or caption or '',
    caption = caption or '',
    place = table.concat(placeParts, ', '),
    year = year or '',
  }
end

function provider.processRenderedPhotos(functionContext, exportContext)
  local settings = exportContext.propertyTable
  local session = exportContext.exportSession
  local series = collectionSeries(exportContext.publishedCollection)
  local count = session:countRenditions()

  local progress = exportContext:configureProgress {
    title = count > 1 and string.format('Publishing %d photos to mannydevelops.com', count)
      or 'Publishing one photo to mannydevelops.com',
  }

  for i, rendition in exportContext:renditions { stopIfCanceled = true } do
    progress:setPortionComplete((i - 1) / count)

    if not rendition.wasSkipped then
      local rendered, pathOrMessage = rendition:waitForRender()
      if progress:isCanceled() then break end

      if not series then
        rendition:uploadFailed('This collection has no series. Edit the collection and choose one.')
      elseif not rendered then
        rendition:uploadFailed(pathOrMessage)
      else
        local fields = photoFields(rendition.photo, series)
        local remoteId = rendition.publishedPhotoId

        local ok, result = LrTasks.pcall(SiteAPI.uploadPhoto, settings, remoteId, pathOrMessage, fields)
        -- The frame was deleted on the site: publish it again as a new frame.
        if not ok and remoteId and tostring(result):find('on the site any more', 1, true) then
          ok, result = LrTasks.pcall(SiteAPI.uploadPhoto, settings, nil, pathOrMessage, fields)
        end

        if ok then
          rendition:recordPublishedPhotoId(result.id)
          rendition:recordPublishedPhotoUrl(result.url)
        else
          rendition:uploadFailed(tostring(result))
        end
        LrFileUtils.delete(pathOrMessage)
      end
    end
  end

  progress:done()
end

-- ── Removing ────────────────────────────────────────────────────────────

function provider.deletePhotosFromPublishedCollection(publishSettings, arrayOfPhotoIds, deletedCallback)
  for _, remoteId in ipairs(arrayOfPhotoIds) do
    local ok, err = LrTasks.pcall(SiteAPI.deletePhoto, publishSettings, remoteId)
    if not ok then
      LrDialogs.message('Could not remove a photo from mannydevelops.com', tostring(err), 'warning')
      return
    end
    deletedCallback(remoteId)
  end
end

--- Runs fn in a task (LrHttp needs one), starting a task only if not already in one.
local function inTask(fn)
  if LrTasks.canYield() then fn() else LrTasks.startAsyncTask(fn) end
end

--- Deleting the collection in Lightroom removes its frames from the site too.
function provider.deletePublishedCollection(publishSettings, info)
  inTask(function()
    local photos = info.publishedCollection:getPublishedPhotos()
    local failed = 0
    for _, published in ipairs(photos) do
      local remoteId = published:getRemoteId()
      if remoteId then
        local ok = LrTasks.pcall(SiteAPI.deletePhoto, publishSettings, remoteId)
        if not ok then failed = failed + 1 end
      end
    end
    if failed > 0 then
      LrDialogs.message(
        'Some frames are still on mannydevelops.com',
        string.format('%d of %d photos could not be removed from the site.', failed, #photos),
        'warning'
      )
    end
  end)
end

-- ── Comments ────────────────────────────────────────────────────────────

function provider.canAddCommentsToService(publishSettings)
  return true
end

function provider.getCommentsFromPublishedCollection(publishSettings, arrayOfPhotoInfo, commentCallback)
  -- Ask in batches so the query string stays short.
  local BATCH = 50
  for start = 1, #arrayOfPhotoInfo, BATCH do
    local batch, ids = {}, {}
    for i = start, math.min(start + BATCH - 1, #arrayOfPhotoInfo) do
      local info = arrayOfPhotoInfo[i]
      if info.remoteId then
        batch[#batch + 1] = info
        ids[#ids + 1] = info.remoteId
      end
    end

    local ok, byPhoto = LrTasks.pcall(SiteAPI.getComments, publishSettings, ids)
    if not ok then return end

    for _, info in ipairs(batch) do
      local comments = {}
      for _, c in ipairs(byPhoto[info.remoteId] or {}) do
        comments[#comments + 1] = {
          commentId = c.id,
          commentText = c.body,
          dateCreated = c.createdAtUnix and LrDate.timeFromPosixDate(c.createdAtUnix) or nil,
          username = c.name,
          realname = c.name,
        }
      end
      commentCallback { publishedPhoto = info, comments = comments }
    end
  end
end

function provider.addCommentToPublishedPhoto(publishSettings, remotePhotoId, commentText)
  local ok, err = LrTasks.pcall(SiteAPI.addComment, publishSettings, remotePhotoId, commentText)
  if not ok then
    LrDialogs.message('Could not post the comment', tostring(err), 'warning')
  end
  return ok
end

return provider
