--[[
  Calls to the site's /api/lr endpoints (app/api/lr in the Next.js repo).
  Every function must run inside an LrTasks task (LrHttp yields), and raises
  a readable error string on failure; callers wrap them in LrTasks.pcall.
]]

local LrHttp = import 'LrHttp'
local LrPasswords = import 'LrPasswords'
local LrStringUtils = import 'LrStringUtils'

local JSON = require 'JSON'

local SiteAPI = {}

local TIMEOUT = 120

--- Site URL without a trailing slash.
function SiteAPI.baseUrl(settings)
  local url = LrStringUtils.trimWhitespace(settings.siteUrl or '')
  return (url:gsub('/+$', ''))
end

local function passwordKey(settings)
  return 'mannydevelops-publish:' .. SiteAPI.baseUrl(settings)
end

--- The API token is kept in the system keychain, not in Lightroom's preferences.
function SiteAPI.storeToken(settings, token)
  LrPasswords.store(passwordKey(settings), token)
end

function SiteAPI.getToken(settings)
  return LrPasswords.retrieve(passwordKey(settings))
end

local function authHeaders(settings, extra)
  local token = SiteAPI.getToken(settings)
  if not token or token == '' then
    error('No API token saved. Open the publish service settings and paste the LR_PUBLISH_TOKEN from the site.', 0)
  end
  local headers = { { field = 'Authorization', value = 'Bearer ' .. token } }
  for _, h in ipairs(extra or {}) do headers[#headers + 1] = h end
  return headers
end

-- Turns an LrHttp result into decoded JSON, or raises a readable error.
local function handle(body, headers, what)
  if not headers or not headers.status then
    local reason = headers and headers.error and (headers.error.name or headers.error.errorCode) or 'no response'
    error(string.format('%s: could not reach the site (%s).', what, tostring(reason)), 0)
  end
  local ok, data = pcall(JSON.decode, body or '')
  if headers.status >= 400 then
    local message = ok and type(data) == 'table' and (data.message or data.error) or ('HTTP ' .. headers.status)
    if headers.status == 401 then message = 'The API token was rejected. Check it in the publish service settings.' end
    error(string.format('%s failed: %s', what, message), 0)
  end
  if not ok then error(string.format('%s: the site sent a response that is not JSON.', what), 0) end
  return data
end

local function get(settings, path, what)
  local body, headers = LrHttp.get(SiteAPI.baseUrl(settings) .. path, authHeaders(settings), TIMEOUT)
  return handle(body, headers, what)
end

local function send(settings, method, path, payload, what)
  local headers = authHeaders(settings, { { field = 'Content-Type', value = 'application/json' } })
  local body, response = LrHttp.post(SiteAPI.baseUrl(settings) .. path, payload and JSON.encode(payload) or '', headers, method, TIMEOUT)
  return handle(body, response, what)
end

-- ── Endpoints ───────────────────────────────────────────────────────────

--- { { slug, title, code }, ... }
function SiteAPI.listSeries(settings)
  return get(settings, '/api/lr/series', 'Loading series').series or {}
end

-- Multipart upload of a rendered JPEG plus string fields.
local function postImage(settings, path, filePath, fields, keys, what)
  local content = {
    { name = 'photo', fileName = 'photo.jpg', filePath = filePath, contentType = 'image/jpeg' },
  }
  for _, key in ipairs(keys) do
    if fields[key] and fields[key] ~= '' then
      content[#content + 1] = { name = key, value = fields[key] }
    end
  end
  local body, headers = LrHttp.postMultipart(SiteAPI.baseUrl(settings) .. path, content, authHeaders(settings), TIMEOUT)
  return handle(body, headers, what)
end

--- Publishes or republishes one rendered JPEG into a portfolio series. Returns { id, url, src }.
--- remoteId nil → new frame; otherwise replaces that frame.
function SiteAPI.uploadPhoto(settings, remoteId, filePath, fields)
  local path = remoteId and ('/api/lr/photos/' .. remoteId) or '/api/lr/photos'
  return postImage(settings, path, filePath, fields, { 'series', 'alt', 'caption', 'place', 'year' },
    remoteId and ('Republishing ' .. remoteId) or 'Publishing')
end

function SiteAPI.deletePhoto(settings, remoteId)
  return send(settings, 'DELETE', '/api/lr/photos/' .. remoteId, nil, 'Removing ' .. remoteId)
end

--- { [frameId] = { { id, name, body, createdAtUnix, source }, ... } }
function SiteAPI.getComments(settings, remoteIds)
  if #remoteIds == 0 then return {} end
  return get(settings, '/api/lr/comments?ids=' .. table.concat(remoteIds, ','), 'Loading comments').comments or {}
end

function SiteAPI.addComment(settings, remoteId, text)
  return send(settings, 'POST', '/api/lr/comments', { photoId = remoteId, body = text }, 'Posting comment')
end

-- ── Shared galleries ────────────────────────────────────────────────────

--- Gallery photo ids look like "gp" + 14 letters/digits; portfolio frames like "adk-10".
function SiteAPI.isGalleryPhotoId(id)
  return type(id) == 'string' and id:match('^gp%w+$') ~= nil
end

local function galleryPayload(fields)
  return {
    title = fields.title,
    description = fields.description or '',
    allowDownloads = fields.allowDownloads == true,
    showNames = fields.showNames == true,
    -- Always sent: '' removes the password; the same password again changes nothing.
    password = fields.password or '',
  }
end

--- Creates (id nil) or updates a gallery. Returns { id, slug, url, ... }.
function SiteAPI.saveGallery(settings, id, fields)
  if id then
    return send(settings, 'PUT', '/api/lr/galleries/' .. id, galleryPayload(fields), 'Updating the gallery')
  end
  return send(settings, 'POST', '/api/lr/galleries', galleryPayload(fields), 'Creating the gallery')
end

--- The gallery as the site has it now (its current link included).
function SiteAPI.getGallery(settings, id)
  return get(settings, '/api/lr/galleries/' .. id, 'Loading the gallery')
end

function SiteAPI.newGalleryLink(settings, id)
  return send(settings, 'POST', '/api/lr/galleries/' .. id .. '/new-link', nil, 'Replacing the gallery link')
end

function SiteAPI.deleteGallery(settings, id)
  return send(settings, 'DELETE', '/api/lr/galleries/' .. id, nil, 'Deleting the gallery')
end

--- Publishes (remoteId nil) or republishes a photo in a gallery. Returns { id, url, src }.
--- A republish also sends the collection's gallery id, so a photo that ended up in
--- another gallery (an earlier publish lost track of its gallery) moves back.
function SiteAPI.uploadGalleryPhoto(settings, galleryId, remoteId, filePath, fields)
  local path = remoteId and ('/api/lr/gallery-photos/' .. remoteId) or ('/api/lr/galleries/' .. galleryId .. '/photos')
  local withGallery = {}
  for k, v in pairs(fields) do withGallery[k] = v end
  withGallery.galleryId = remoteId and galleryId or nil
  return postImage(settings, path, filePath, withGallery, { 'alt', 'caption', 'place', 'year', 'capturedAt', 'cover', 'galleryId' },
    remoteId and 'Republishing a gallery photo' or 'Publishing to the gallery')
end

--- { id, galleryId, url } for a published gallery photo.
function SiteAPI.getGalleryPhoto(settings, remoteId)
  return get(settings, '/api/lr/gallery-photos/' .. remoteId, 'Looking up a gallery photo')
end

function SiteAPI.deleteGalleryPhoto(settings, remoteId)
  return send(settings, 'DELETE', '/api/lr/gallery-photos/' .. remoteId, nil, 'Removing a gallery photo')
end

--- { [photoId] = favorites }
function SiteAPI.getFavoriteCounts(settings, ids)
  if #ids == 0 then return {} end
  return get(settings, '/api/lr/favorites?ids=' .. table.concat(ids, ','), 'Loading favorites').counts or {}
end

return SiteAPI
