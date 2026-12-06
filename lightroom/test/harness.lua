-- Runs the real plugin code (PublishServiceProvider.lua, SiteAPI.lua, JSON.lua)
-- outside Lightroom, with stub Lr* modules, against a running site (npm run dev).
-- LrHttp is backed by curl. Creates and deletes its own test frames and galleries.
--
--   lua lightroom/test/harness.lua lightroom/MannyDevelops.lrplugin http://localhost:3000 "$LR_PUBLISH_TOKEN" a.jpg b.jpg
--
-- It can't exercise Lightroom itself (dialog layout, keychain, catalog writes):
-- that still needs a real publish in Lightroom Classic.

local pluginDir, baseUrl, token, jpeg1, jpeg2 = ...
package.path = pluginDir .. '/?.lua;' .. package.path

local function shquote(s) return "'" .. tostring(s):gsub("'", "'\\''") .. "'" end

local function curl(args)
  local tmp = os.tmpname()
  local cmd = 'curl -s -o ' .. shquote(tmp) .. " -w '%{http_code}' " .. args
  local p = io.popen(cmd)
  local code = tonumber(p:read('*a'))
  p:close()
  local f = io.open(tmp, 'rb'); local body = f and f:read('*a') or ''; if f then f:close() end
  os.remove(tmp)
  if not code or code == 0 then return nil, { error = { name = 'curl failed' } } end
  return body, { status = code }
end

local function headerArgs(headers)
  local out = {}
  for _, h in ipairs(headers or {}) do out[#out + 1] = '-H ' .. shquote(h.field .. ': ' .. h.value) end
  return table.concat(out, ' ')
end

-- Lightroom's catalog getters yield, and Lua 5.1 (Lightroom's Lua) can't yield
-- inside a plain pcall: the call fails ("Yielding is not allowed within a C or
-- metamethod call"). Only LrTasks.pcall is safe. Reproduce that here, since the
-- harness's own Lua allows it.
local realPcall = pcall
local plainPcallDepth = 0
local function guardedPcall(fn, ...)
  plainPcallDepth = plainPcallDepth + 1
  local r = table.pack(realPcall(fn, ...))
  plainPcallDepth = plainPcallDepth - 1
  return table.unpack(r, 1, r.n)
end
local function lrTasksPcall(fn, ...)
  local saved = plainPcallDepth
  plainPcallDepth = 0
  local r = table.pack(realPcall(fn, ...))
  plainPcallDepth = saved
  return table.unpack(r, 1, r.n)
end
function catalogYield()
  if plainPcallDepth > 0 then error('Yielding is not allowed within a C or metamethod call', 2) end
end

local log = {}
local stubs = {
  LrHttp = {
    get = function(url, headers) return curl(headerArgs(headers) .. ' ' .. shquote(url)) end,
    post = function(url, body, headers, method)
      return curl('-X ' .. (method or 'POST') .. ' ' .. headerArgs(headers) .. ' --data-binary ' .. shquote(body) .. ' ' .. shquote(url))
    end,
    postMultipart = function(url, content, headers)
      local parts = {}
      for _, c in ipairs(content) do
        if c.filePath then
          parts[#parts + 1] = '-F ' .. shquote(c.name .. '=@' .. c.filePath .. ';type=' .. c.contentType)
        else
          parts[#parts + 1] = '--form-string ' .. shquote(c.name .. '=' .. c.value)
        end
      end
      return curl(headerArgs(headers) .. ' ' .. table.concat(parts, ' ') .. ' ' .. shquote(url))
    end,
    openUrlInBrowser = function(url) log[#log + 1] = 'open ' .. url; _G.__lastOpened = url end,
  },
  LrPasswords = (function()
    local store = {}
    return { store = function(k, v) store[k] = v end, retrieve = function(k) return store[k] end }
  end)(),
  LrStringUtils = { trimWhitespace = function(s) return (s:gsub('^%s+', ''):gsub('%s+$', '')) end },
  LrTasks = {
    pcall = lrTasksPcall,
    startAsyncTask = function(fn) fn() end,
    canYield = function() return true end,
  },
  LrDate = {
    timeToUserFormat = function(t, fmt) return os.date(fmt, math.floor(t + 978307200)) end,
    timeFromPosixDate = function(t) return t - 978307200 end,
  },
  LrFileUtils = { delete = function(path) log[#log + 1] = 'delete temp ' .. path end },
  LrDialogs = {
    message = function(title, msg) log[#log + 1] = 'DIALOG ' .. title .. ': ' .. tostring(msg) end,
    confirm = function() return 'ok' end,
  },
  LrView = { bind = function(k) return k end, share = function(k) return k end },
  LrMD5 = { digest = function(s) return s end },
}
_G.import = function(name) return assert(stubs[name], 'no stub for ' .. name) end
_G.pcall = guardedPcall -- what the plugin sees: Lightroom's yield-unsafe pcall

local provider = dofile(pluginDir .. '/PublishServiceProvider.lua')
local check = function(cond, msg) if not cond then error('FAILED: ' .. msg, 2) end print('ok  ' .. msg) end

-- Settings dialog: paste token, test connection.
local settings = { siteUrl = baseUrl .. '/', apiTokenInput = token, connectionStatus = '', seriesCache = '' }
provider.startDialog(settings)
check(settings.connectionStatus:find('Paste the token') ~= nil, 'dialog asks for a token when none is saved')
settings.apiTokenInput = token
-- testConnection is local; reach it through the button's action by building the dialog.
local f = setmetatable({}, { __index = function(_, kind) return function(_, t) t = t or {}; t._kind = kind; return t end end })
local sections = provider.sectionsForTopOfDialog(f, settings)
local function findButton(t)
  if type(t) ~= 'table' then return nil end
  if t._kind == 'push_button' then return t end
  for _, v in pairs(t) do local b = findButton(v); if b then return b end end
end
findButton(sections).action()
check(settings.connectionStatus:find('^Connected%. 6 series') ~= nil, 'test connection stores token and loads series: ' .. settings.connectionStatus)
check(settings.apiTokenInput == '', 'typed token is cleared from settings after saving')

-- Export settings are clamped.
local ex = { LR_jpeg_quality = 1.0, LR_size_maxHeight = 6000 }
provider.updateExportSettings(ex)
check(ex.LR_jpeg_quality == 0.9 and ex.LR_size_maxHeight == 2560 and ex.LR_removeLocationMetadata, 'export settings clamped')
local small = { LR_size_maxHeight = 1000, LR_size_maxWidth = 1000 }
provider.updateExportSettings(small)
check(small.LR_size_maxHeight == 2560 and small.LR_size_maxWidth == 2560 and small.LR_size_doNotEnlarge, 'a 1000 px export setting is raised to 2560 px')

-- Collection settings: series picked from the collection name.
local cs = { type = 'series' }
provider.viewForCollectionSettings(f, settings, { collectionSettings = cs, name = 'Steam City' })
check(cs.series == 'steam-city', 'a series collection named "Steam City" maps to steam-city')

-- Fake photo, rendition and export context.
local function fakePhoto(meta)
  return {
    getFormattedMetadata = function(_, k) return meta[k] or '' end,
    getRawMetadata = function(_, k) if k == 'dateTimeOriginal' then return meta.time end end,
  }
end

-- A published collection: settings, remote id/url, published photos.
function fakeCollection(cs, name)
  local pc = { cs = cs, name = name or 'Test collection', photos = {} }
  pc.getCollectionInfoSummary = function(self) return { collectionSettings = self.cs, name = self.name } end
  pc.getRemoteId = function(self) catalogYield(); return self.remoteId end
  pc.getRemoteUrl = function(self) catalogYield(); return self.remoteUrl end
  pc.getName = function(self) return self.name end
  pc.getPublishedPhotos = function(self)
    catalogYield()
    local out = {}
    for _, id in ipairs(self.photos) do out[#out + 1] = { getRemoteId = function() catalogYield(); return id or nil end } end
    return out
  end
  return pc
end

local function publish(series, renditionSpecs)
  local renditions = {}
  for i, spec in ipairs(renditionSpecs) do
    local copy = os.tmpname() .. '.jpg'
    os.execute('cp ' .. shquote(spec.file) .. ' ' .. shquote(copy))
    renditions[i] = {
      photo = fakePhoto(spec.meta),
      publishedPhotoId = spec.remoteId,
      waitForRender = function() return true, copy end,
      recordPublishedPhotoId = function(self, id) self.recordedId = id end,
      recordPublishedPhotoUrl = function(self, url) self.recordedUrl = url end,
      uploadFailed = function(self, msg) self.failed = msg end,
    }
  end
  local pc = type(series) == 'table' and series or fakeCollection({ series = series })
  local ctx = {
    propertyTable = settings,
    exportSession = {
      countRenditions = function() return #renditions end,
      recordRemoteCollectionId = function(_, id) pc.remoteId = id end,
      recordRemoteCollectionUrl = function(_, url) pc.remoteUrl = url end,
    },
    publishedCollection = pc,
    configureProgress = function()
      return { setPortionComplete = function() end, isCanceled = function() return false end, done = function() end }
    end,
    renditions = function()
      local i = 0
      return function() i = i + 1; if renditions[i] then return i, renditions[i] end end
    end,
  }
  provider.processRenderedPhotos({}, ctx)
  return renditions
end

-- 2001-01-01 Cocoa epoch: 2025-06-15 ≈ 771,638,400
local r = publish('after-dark', {
  { file = jpeg1, meta = { title = 'Harness test frame', caption = 'Harness caption', city = 'New York', country = 'USA', time = 771638400 } },
})[1]
check(r.failed == nil and r.recordedId ~= nil, 'publish records an id: ' .. tostring(r.recordedId or r.failed))
check(r.recordedUrl:find('/work/after%-dark/' .. r.recordedId:gsub('%-', '%%-')) ~= nil, 'published URL: ' .. r.recordedUrl)
local id = r.recordedId

local re = publish('after-dark', { { file = jpeg2, remoteId = id, meta = { caption = 'Only a caption now' } } })[1]
check(re.failed == nil and re.recordedId == id, 'republish keeps the same id')

local none = publish(nil, { { file = jpeg1, meta = {} } })[1]
check(none.failed and none.failed:find('Choose a type') ~= nil, 'collection with no type and no series fails with a clear message: ' .. tostring(none.failed))

-- Comments: post from Lightroom, then read back.
check(provider.addCommentToPublishedPhoto(settings, id, 'Posted from the harness — ñ "quotes"') == true, 'comment posted from Lightroom')
local got
provider.getCommentsFromPublishedCollection(settings, { { remoteId = id }, { remoteId = 'ttg-07' } }, function(t)
  if t.publishedPhoto.remoteId == id then got = t.comments end
end)
check(got and #got == 1 and got[1].commentText == 'Posted from the harness — ñ "quotes"' and got[1].dateCreated, 'comments read back with text and date')

-- Delete.
local deleted = {}
provider.deletePhotosFromPublishedCollection(settings, { id }, function(rid) deleted[#deleted + 1] = rid end)
check(deleted[1] == id, 'delete calls back with the removed id')

-- Republish of a deleted frame falls back to publishing a new one.
local again = publish('after-dark', { { file = jpeg1, remoteId = id, meta = { title = 'Back again' } } })[1]
check(again.failed == nil and again.recordedId ~= nil, 'republishing a frame deleted on the site publishes it anew as ' .. tostring(again.recordedId))
provider.deletePhotosFromPublishedCollection(settings, { again.recordedId }, function() end)

-- (bad-token check runs at the end, it breaks the stored token)
local function badTokenCheck()
-- Bad token surfaces a readable error.
stubs.LrPasswords.store('mannydevelops-publish:' .. baseUrl, 'wrong-token')
local bad = publish('after-dark', { { file = jpeg1, meta = {} } })[1]
check(bad.failed and bad.failed:find('token was rejected') ~= nil, 'wrong token: ' .. tostring(bad.failed))

end

dofile(pluginDir .. '/../test/gallery-checks.lua')(provider, settings, publish, fakeCollection, check, f, curl, shquote, baseUrl, token, jpeg1, jpeg2, stubs)
badTokenCheck()

for _, l in ipairs(log) do if l:find('^DIALOG') then print('    ' .. l) end end
print('ALL PLUGIN CHECKS PASSED')

