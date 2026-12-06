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
  -- Always 2560 px on the long edge (never upscaled): the site shows photos full
  -- screen and offers them as downloads, so a smaller export setting (Lightroom
  -- often defaults to 1000 px) would look soft.
  settings.LR_size_maxHeight = maxEdge
  settings.LR_size_maxWidth = maxEdge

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

-- ── Collections: a portfolio series or a shared gallery ────────────────

function provider.getCollectionBehaviorInfo(publishSettings)
  return {
    defaultCollectionName = 'After Dark',
    defaultCollectionCanBeDeleted = true,
    canAddCollection = true,
    maxCollectionSetDepth = 0,
  }
end

local function settingsOf(publishedCollection)
  local summary = publishedCollection and publishedCollection:getCollectionInfoSummary()
  return summary and summary.collectionSettings or nil
end

--- 'series', 'gallery', or nil when no type has been chosen. Collections made
--- before galleries existed have a series and no type: they are series.
local function collectionKind(cs)
  if not cs then return nil end
  if cs.type == 'gallery' then return 'gallery' end
  if cs.type == 'series' then return 'series' end
  if (cs.type == nil or cs.type == '') and cs.series and cs.series ~= '' then return 'series' end
  return nil
end

local function collectionSeries(publishedCollection)
  local cs = settingsOf(publishedCollection)
  return cs and cs.series and cs.series ~= '' and cs.series or nil
end

--- The series whose title matches the collection's name, or '' (choose one).
local function seriesForName(items, name)
  for _, item in ipairs(items) do
    if name and item.title:lower() == name:lower() then return item.value end
  end
  return ''
end

-- Must be LrTasks.pcall inside a task: Lightroom's catalog getters (getRemoteId,
-- getPublishedPhotos…) yield, and Lua 5.1 can't yield inside a plain pcall, so a
-- plain pcall here always failed and returned the fallback. That made every
-- publish forget its gallery and create a new one.
local function safe(fn, fallback)
  local ok, result
  if LrTasks.canYield() then ok, result = LrTasks.pcall(fn) else ok, result = pcall(fn) end
  if ok then return result end
  return fallback
end

--- What the site needs to create or update a gallery, from collection settings.
local function galleryFields(cs, collectionName)
  local title = cs.galleryTitle
  if not title or title == '' then title = collectionName or 'Shared gallery' end
  return {
    title = title,
    description = cs.galleryDescription or '',
    allowDownloads = cs.allowDownloads == true,
    showNames = cs.showNames == true,
    password = cs.password or '',
  }
end

local function small(f, text)
  return f:static_text { title = text, font = '<system/small>', width_in_chars = 46, height_in_lines = 2 }
end

function provider.viewForCollectionSettings(f, publishSettings, info)
  local cs = assert(info.collectionSettings)
  local items = cachedSeries(publishSettings)
  local pc = info.publishedCollection

  -- Defaults. A new collection has no type: publishing is refused until one is chosen,
  -- so client photos can't land in the portfolio by accident.
  if collectionKind(cs) == 'series' and (cs.type == nil or cs.type == '') then cs.type = 'series' end
  if cs.type == nil then cs.type = '' end
  if cs.series == nil then cs.series = '' end
  if cs.type == 'series' and cs.series == '' then cs.series = seriesForName(items, info.name) end
  if not cs.galleryTitle or cs.galleryTitle == '' then cs.galleryTitle = info.name or '' end
  if cs.galleryDescription == nil then cs.galleryDescription = '' end
  if cs.allowDownloads == nil then cs.allowDownloads = false end
  if cs.showNames == nil then cs.showNames = false end
  if cs.password == nil then cs.password = '' end
  -- The link: what we last saw, then the live one from the site ("New link" changes it
  -- without a publish, so the URL Lightroom recorded can be out of date).
  if not cs.galleryUrl or cs.galleryUrl == '' then
    cs.galleryUrl = pc and safe(function() return pc:getRemoteUrl() end, nil) or ''
  end
  local galleryId = pc and safe(function() return pc:getRemoteId() end, nil)
  if galleryId and collectionKind(cs) == 'gallery' then
    LrTasks.startAsyncTask(function()
      local ok, g = LrTasks.pcall(SiteAPI.getGallery, publishSettings, galleryId)
      if ok and g and g.url then cs.galleryUrl = g.url end
    end)
  end

  -- The type is locked once a photo has actually been uploaded (has a remote id).
  -- Photos waiting in the collection to be published don't count.
  local published = pc and safe(function()
    for _, photo in ipairs(pc:getPublishedPhotos()) do
      if photo:getRemoteId() then return true end
    end
    return false
  end, true) or false

  if type(cs.addObserver) == 'function' then
    cs:addObserver('type', function(props, key, value)
      if value == 'series' and (props.series or '') == '' then props.series = seriesForName(items, info.name) end
    end)
  end

  local seriesPicker
  if #items > 0 then
    local choices = { { title = 'Choose a series…', value = '' } }
    for _, item in ipairs(items) do choices[#choices + 1] = item end
    seriesPicker = f:popup_menu { value = bind 'series', items = choices, width_in_chars = 24 }
  else
    seriesPicker = f:edit_field { value = bind 'series', width_in_chars = 24, immediate = true }
  end

  local isType = function(kind)
    return bind { key = 'type', transform = function(value) return value == kind end }
  end

  local newLinkButton = f:push_button {
    title = 'New link',
    enabled = bind { key = 'galleryUrl', transform = function(value) return value ~= nil and value ~= '' end },
    action = function()
      local galleryId = pc and safe(function() return pc:getRemoteId() end, nil)
      if not galleryId then return end
      LrTasks.startAsyncTask(function()
        local answer = LrDialogs.confirm(
          'Replace the gallery link?',
          'The current link stops working. Favorites and comments are kept. Send the new link to the people who should keep access.',
          'New link'
        )
        if answer ~= 'ok' then return end
        local ok, result = LrTasks.pcall(SiteAPI.newGalleryLink, publishSettings, galleryId)
        if ok then
          cs.galleryUrl = result.url
        else
          LrDialogs.message('Could not replace the link', tostring(result), 'warning')
        end
      end)
    end,
  }

  return f:group_box {
    title = 'mannydevelops.com',
    size = 'small',
    fill_horizontal = 1,
    bind_to_object = cs,

    f:column {
      spacing = f:control_spacing(),
      f:row {
        f:static_text { title = 'Type:', width = share 'collectionLabel', alignment = 'right' },
        f:popup_menu {
          value = bind 'type',
          enabled = not published,
          width_in_chars = 24,
          items = {
            { title = 'Choose…', value = '' },
            { title = 'Portfolio series', value = 'series' },
            { title = 'Shared gallery (private link)', value = 'gallery' },
          },
        },
      },
      f:static_text {
        visible = published,
        title = 'Locked because photos are published. To change it, make a new collection.',
        font = '<system/small>',
      },

      -- Portfolio series
      f:column {
        visible = isType('series'),
        spacing = f:control_spacing(),
        f:row {
          f:static_text { title = 'Series:', width = share 'collectionLabel', alignment = 'right' },
          seriesPicker,
        },
        small(f, #items > 0 and 'New frames are added after the series\' existing ones.'
          or 'Enter the series slug (e.g. after-dark), or use Test connection in the service settings to load the list.'),
      },

      -- Shared gallery
      f:column {
        visible = isType('gallery'),
        spacing = f:control_spacing(),
        f:row {
          f:static_text { title = 'Title:', width = share 'collectionLabel', alignment = 'right' },
          f:edit_field { value = bind 'galleryTitle', width_in_chars = 30, immediate = true },
        },
        f:row {
          f:static_text { title = 'Description:', width = share 'collectionLabel', alignment = 'right' },
          f:edit_field { value = bind 'galleryDescription', width_in_chars = 30, height_in_lines = 3 },
        },
        f:row {
          f:spacer { width = share 'collectionLabel' },
          f:checkbox { title = 'Allow free downloads', value = bind 'allowDownloads' },
        },
        f:row {
          f:spacer { width = share 'collectionLabel' },
          f:checkbox { title = 'Show visitors who favorited each photo', value = bind 'showNames' },
        },
        f:row {
          f:static_text { title = 'Password:', width = share 'collectionLabel', alignment = 'right' },
          f:password_field { value = bind 'password', width_in_chars = 20, immediate = true },
        },
        f:row {
          f:spacer { width = share 'collectionLabel' },
          small(f, 'Optional. Changing it asks everyone for the new one; leave empty for no password.'),
        },
        f:row {
          f:static_text { title = 'Link:', width = share 'collectionLabel', alignment = 'right' },
          f:static_text {
            title = bind { key = 'galleryUrl', transform = function(value)
              return (value and value ~= '') and value or 'Created when you first publish'
            end },
            selectable = true,
            width_in_chars = 34,
          },
        },
        f:row {
          f:spacer { width = share 'collectionLabel' },
          newLinkButton,
        },
      },
    },
  }
end

--- Pushes gallery settings to the site as soon as they're saved (title,
--- description, downloads, names, password), so no republish is needed.
function provider.updateCollectionSettings(publishSettings, info)
  local cs = info.collectionSettings
  if collectionKind(cs) ~= 'gallery' then return end
  local pc = info.publishedCollection
  local galleryId = pc and safe(function() return pc:getRemoteId() end, nil)
  if not galleryId then return end -- not on the site yet: created on first publish
  local fields = galleryFields(cs, info.name)
  local run = function()
    local ok, err = LrTasks.pcall(SiteAPI.saveGallery, publishSettings, galleryId, fields)
    if not ok then LrDialogs.message('Could not update the gallery on mannydevelops.com', tostring(err), 'warning') end
  end
  if LrTasks.canYield() then run() else LrTasks.startAsyncTask(run) end
end

function provider.goToPublishedCollection(publishSettings, info)
  local cs = settingsOf(info.publishedCollection)
  if collectionKind(cs) == 'gallery' then
    local pc = info.publishedCollection
    local url = (cs.galleryUrl ~= nil and cs.galleryUrl ~= '' and cs.galleryUrl)
      or safe(function() return pc:getRemoteUrl() end, nil) or info.remoteUrl
    local galleryId = safe(function() return pc:getRemoteId() end, nil)
    LrTasks.startAsyncTask(function()
      -- Ask the site for the current link, in case it was replaced since the last publish.
      if galleryId then
        local ok, g = LrTasks.pcall(SiteAPI.getGallery, publishSettings, galleryId)
        if ok and g and g.url then url = g.url end
      end
      if url then LrHttp.openUrlInBrowser(url) end
    end)
    return
  end
  local series = collectionSeries(info.publishedCollection)
  LrHttp.openUrlInBrowser(SiteAPI.baseUrl(publishSettings) .. (series and ('/work/' .. series) or '/work'))
end

-- ── Publishing ──────────────────────────────────────────────────────────

-- Changes to these fields mark photos as "Modified Photos to Re-Publish".
function provider.metadataThatTriggersRepublish(publishSettings)
  -- keywords: so adding or removing the "cover" keyword updates the gallery cover.
  return { default = false, title = true, caption = true, location = true, dateCreated = true, keywords = true }
end

local function nonEmpty(s)
  return s ~= nil and s ~= '' and s or nil
end

--- True if the photo has the keyword "cover" (any case): it becomes the gallery's
--- cover, used for link previews. Exports carry copyright metadata only, so the
--- keyword never ends up in the published file.
local function isCover(photo)
  local tags = photo:getFormattedMetadata('keywordTags') or ''
  for tag in tags:gmatch('[^,]+') do
    if tag:match('^%s*(.-)%s*$'):lower() == 'cover' then return true end
  end
  return false
end

local function photoFields(photo, series)
  local title = nonEmpty(photo:getFormattedMetadata('title'))
  local caption = nonEmpty(photo:getFormattedMetadata('caption'))
  local placeParts = {}
  for _, key in ipairs({ 'city', 'country' }) do
    local v = nonEmpty(photo:getFormattedMetadata(key))
    if v then placeParts[#placeParts + 1] = v end
  end
  local year, capturedAt
  local t = photo:getRawMetadata('dateTimeOriginal') or photo:getRawMetadata('dateTime')
  if t then
    year = LrDate.timeToUserFormat(t, '%Y')
    capturedAt = LrDate.timeToUserFormat(t, '%Y-%m-%dT%H:%M:%S')
  end
  return {
    series = series,
    alt = title or caption or '',
    caption = caption or '',
    place = table.concat(placeParts, ', '),
    year = year or '',
    capturedAt = capturedAt or '',
    cover = isCover(photo) and '1' or '0',
  }
end

--- The gallery this collection's already-published photos live in, if any.
--- Lightroom can lose (or never save) the collection's own gallery id, e.g. when
--- a publish is interrupted; the photos still know where they are.
local function galleryOfPublishedPhotos(settings, pc)
  local ids = {}
  for _, photo in ipairs(safe(function() return pc:getPublishedPhotos() end, {}) or {}) do
    ids[#ids + 1] = safe(function() return photo:getRemoteId() end, nil)
  end
  local tried = 0
  for _, id in ipairs(ids) do
    if SiteAPI.isGalleryPhotoId(id) then
      local ok, found = LrTasks.pcall(SiteAPI.getGalleryPhoto, settings, id)
      if ok and found and found.galleryId then return found.galleryId end
      tried = tried + 1
      if tried >= 3 then return nil end -- deleted on the site; don't query every photo
    end
  end
  return nil
end

--- Creates the gallery on the site, or updates it, from the collection settings.
--- Prefers the gallery the collection's photos are already in; creates one only
--- when there is none (first publish, or everything was deleted on the site).
local function syncGallery(settings, pc, cs)
  local fields = galleryFields(cs, safe(function() return pc:getName() end, nil))
  local recorded = safe(function() return pc:getRemoteId() end, nil)
  local owner = galleryOfPublishedPhotos(settings, pc)
  for _, galleryId in ipairs({ owner, recorded }) do
    if galleryId then
      local ok, result = LrTasks.pcall(SiteAPI.saveGallery, settings, galleryId, fields)
      if ok then return result end
      if not tostring(result):find("isn't on the site", 1, true) then error(result, 0) end
    end
  end
  return SiteAPI.saveGallery(settings, nil, fields)
end

function provider.processRenderedPhotos(functionContext, exportContext)
  local settings = exportContext.propertyTable
  local session = exportContext.exportSession
  local pc = exportContext.publishedCollection
  local cs = settingsOf(pc)
  local kind = collectionKind(cs)
  local count = session:countRenditions()

  local progress = exportContext:configureProgress {
    title = count > 1 and string.format('Publishing %d photos to mannydevelops.com', count)
      or 'Publishing one photo to mannydevelops.com',
  }

  -- Why every photo in this publish fails, if something is wrong with the collection.
  local problem
  local gallery
  if not kind then
    problem = 'Choose a type for this collection (Portfolio series or Shared gallery): right-click it and choose Edit Collection.'
  elseif kind == 'series' and not collectionSeries(pc) then
    problem = 'This collection has no series. Edit the collection and choose one.'
  elseif kind == 'gallery' then
    local ok, result = LrTasks.pcall(syncGallery, settings, pc, cs)
    if ok then
      gallery = result
      session:recordRemoteCollectionId(gallery.id)
      session:recordRemoteCollectionUrl(gallery.url)
    else
      problem = tostring(result)
    end
  end

  for i, rendition in exportContext:renditions { stopIfCanceled = true } do
    progress:setPortionComplete((i - 1) / count)

    if not rendition.wasSkipped then
      local rendered, pathOrMessage = rendition:waitForRender()
      if progress:isCanceled() then break end

      if problem then
        rendition:uploadFailed(problem)
      elseif not rendered then
        rendition:uploadFailed(pathOrMessage)
      else
        local fields = photoFields(rendition.photo, kind == 'series' and cs.series or nil)
        local remoteId = rendition.publishedPhotoId
        local upload = function(id)
          if kind == 'gallery' then
            return LrTasks.pcall(SiteAPI.uploadGalleryPhoto, settings, gallery.id, id, pathOrMessage, fields)
          end
          return LrTasks.pcall(SiteAPI.uploadPhoto, settings, id, pathOrMessage, fields)
        end

        local ok, result = upload(remoteId)
        -- Deleted on the site in the meantime: publish it again as a new photo.
        if not ok and remoteId and tostring(result):find('on the site any more', 1, true) then
          ok, result = upload(nil)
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
    local remove = SiteAPI.isGalleryPhotoId(remoteId) and SiteAPI.deleteGalleryPhoto or SiteAPI.deletePhoto
    local ok, err = LrTasks.pcall(remove, publishSettings, remoteId)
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
    local pc = info.publishedCollection
    if collectionKind(settingsOf(pc) or info.collectionSettings) == 'gallery' then
      local galleryId = safe(function() return pc:getRemoteId() end, nil)
      if galleryId then
        local ok, err = LrTasks.pcall(SiteAPI.deleteGallery, publishSettings, galleryId)
        if not ok then LrDialogs.message('Could not delete the gallery on mannydevelops.com', tostring(err), 'warning') end
      end
      return
    end
    local photos = info.publishedCollection:getPublishedPhotos()
    local failed = 0
    for _, published in ipairs(photos) do
      local remoteId = published:getRemoteId()
      if remoteId then
        local remove = SiteAPI.isGalleryPhotoId(remoteId) and SiteAPI.deleteGalleryPhoto or SiteAPI.deletePhoto
        local ok = LrTasks.pcall(remove, publishSettings, remoteId)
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

-- Label for the count Lightroom shows in the Comments panel.
provider.titleForPhotoRating = 'Favorites'

--- Favorite counts on shared-gallery photos, shown in the Comments panel.
function provider.getRatingsFromPublishedCollection(publishSettings, arrayOfPhotoInfo, ratingCallback)
  local infos, ids = {}, {}
  for _, info in ipairs(arrayOfPhotoInfo) do
    if SiteAPI.isGalleryPhotoId(info.remoteId) then
      infos[#infos + 1] = info
      ids[#ids + 1] = info.remoteId
    end
  end
  for start = 1, #ids, 50 do
    local batch = {}
    for i = start, math.min(start + 49, #ids) do batch[#batch + 1] = ids[i] end
    local ok, counts = LrTasks.pcall(SiteAPI.getFavoriteCounts, publishSettings, batch)
    if not ok then return end
    for i = start, math.min(start + 49, #ids) do
      ratingCallback { publishedPhoto = infos[i], rating = counts[ids[i]] or 0 }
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
