-- Shared-gallery checks for the plugin harness (lightroom/test/harness.lua).
return function(provider, settings, publish, fakeCollection, check, f, curl, shquote, baseUrl, token, jpeg1, jpeg2, stubs)
  local JSON = require 'JSON'
  local function api(args) -- curl → status, decoded JSON
    local body, h = curl(args)
    local ok, data = pcall(JSON.decode, body or '')
    return h and h.status, ok and data or nil
  end
  local function find(view, pred)
    if type(view) ~= 'table' then return nil end
    if pred(view) then return view end
    for _, v in pairs(view) do
      local hit = find(v, pred)
      if hit then return hit end
    end
  end

  print('— shared galleries —')

  -- A new collection has no type, and nothing is picked for it.
  local fresh = {}
  provider.viewForCollectionSettings(f, settings, { collectionSettings = fresh, name = 'Smith family' })
  check((fresh.type or '') == '' and (fresh.series or '') == '', 'new collection starts with no type and no series')
  local untyped = publish(fakeCollection(fresh, 'Smith family'), { { file = jpeg1, meta = {} } })[1]
  check(untyped.failed and untyped.failed:find('Choose a type') ~= nil, 'publishing an untyped collection is refused: ' .. tostring(untyped.failed))

  -- Choosing "Portfolio series" picks the series named like the collection.
  local named = { addObserver = function(self, key, fn) self._observers = self._observers or {}; table.insert(self._observers, fn) end }
  provider.viewForCollectionSettings(f, settings, { collectionSettings = named, name = 'Steam City' })
  named.type = 'series'
  if named._observers then for _, fn in ipairs(named._observers) do fn(named, 'type', 'series') end end
  check(named.series == 'steam-city', 'choosing series picks the one named like the collection: ' .. tostring(named.series))

  -- Photos added to a collection but never published don't lock its type.
  local pending = fakeCollection({}, 'Pending family')
  pending.photos = { false, false }  -- in the collection, not uploaded yet (no remote id)
  local pendingView = provider.viewForCollectionSettings(f, settings, { collectionSettings = pending.cs, publishedCollection = pending, name = 'Pending family' })
  local pendingMenu = find(pendingView, function(v) return v._kind == 'popup_menu' and v.value == 'type' end)
  check(pendingMenu and pendingMenu.enabled == true, 'type stays editable while no photo has been uploaded')

  -- Gallery collection: publish creates the gallery and records it on the collection.
  local cs = { type = 'gallery', galleryTitle = 'Harness Family', galleryDescription = 'From the harness',
    allowDownloads = true, showNames = false, password = 'pw1' }
  local pc = fakeCollection(cs, 'Harness Family')
  local photos = publish(pc, {
    { file = jpeg1, meta = { title = 'Gallery one', time = 771638400 } },
    { file = jpeg2, meta = { title = 'Gallery two', time = 771638500, keywordTags = 'family, Cover, 2026' } },
  })
  check(pc.remoteId and pc.remoteId:match('^[0-9a-f%-]+$') ~= nil, 'gallery publish records the collection remote id')
  check(pc.remoteUrl and pc.remoteUrl:find('/g/[A-Za-z0-9]+$') ~= nil, 'gallery publish records the gallery URL: ' .. tostring(pc.remoteUrl))
  check(photos[1].recordedId and photos[1].recordedId:match('^gp[A-Za-z0-9]+$') ~= nil, 'gallery photos get gp ids: ' .. tostring(photos[1].recordedId or photos[1].failed))
  check(photos[2].recordedUrl and photos[2].recordedUrl:find(pc.remoteUrl, 1, true) == 1, 'photo URL sits under the gallery URL')
  local gid, p1, p2 = pc.remoteId, photos[1].recordedId, photos[2].recordedId
  pc.photos = { p1, p2 }
  local slug = pc.remoteUrl:match('/g/([A-Za-z0-9]+)$')
  local auth = '-H ' .. shquote('Authorization: Bearer ' .. token)

  local st, g = api(auth .. ' ' .. shquote(baseUrl .. '/api/lr/galleries/' .. gid))
  check(st == 200 and g.title == 'Harness Family' and g.allowDownloads == true and g.hasPassword == true, 'gallery settings reached the site')
  check(g.coverPhotoId == p2, 'the photo with the keyword "cover" becomes the gallery cover: ' .. tostring(g.coverPhotoId))
  check(provider.metadataThatTriggersRepublish(settings).keywords == true, 'adding or removing a keyword marks the photo for republish')

  local re = publish(pc, { { file = jpeg2, remoteId = p1, meta = { title = 'Gallery one, edited' } } })[1]
  check(re.failed == nil and re.recordedId == p1, 'gallery republish keeps the photo id')

  -- If Lightroom lost the collection's gallery id (or it points at another gallery),
  -- publishing re-attaches to the gallery its photos are actually in, instead of
  -- creating a new, empty gallery.
  local lost = fakeCollection(cs, 'Harness Family')
  lost.photos = { p1, p2 }
  publish(lost, { { file = jpeg1, remoteId = p1, meta = { title = 'Gallery one, again' } } })
  check(lost.remoteId == gid, 'a collection that lost its gallery id re-attaches to its photos\' gallery: ' .. tostring(lost.remoteId))
  local stray = fakeCollection(cs, 'Harness Family')
  stray.photos = { p1, p2 }
  stray.remoteId = '00000000-0000-0000-0000-000000000000'
  publish(stray, { { file = jpeg1, remoteId = p2, meta = { title = 'Gallery two, again' } } })
  check(stray.remoteId == gid, 'a collection pointing at the wrong gallery is pointed back at its photos\' gallery')

  -- A photo that an earlier publish put in a duplicate gallery moves back into the
  -- collection's gallery when it's republished.
  local _, dup = api(auth .. " -H 'Content-Type: application/json' -d '{\"title\":\"Harness Family duplicate\"}' " .. shquote(baseUrl .. '/api/lr/galleries'))
  local _, q = api(auth .. ' -F ' .. shquote('photo=@' .. jpeg1 .. ';type=image/jpeg') .. ' ' .. shquote(baseUrl .. '/api/lr/galleries/' .. dup.id .. '/photos'))
  local split = fakeCollection(cs, 'Harness Family')
  split.photos = { p1, q.id }
  local moved = publish(split, { { file = jpeg2, remoteId = q.id, meta = { title = 'Strayed' } } })[1]
  local _, where = api(auth .. ' ' .. shquote(baseUrl .. '/api/lr/gallery-photos/' .. q.id))
  check(moved.failed == nil and moved.recordedId == q.id and where.galleryId == gid,
    'republishing a photo stranded in a duplicate gallery moves it into the collection\'s gallery: ' .. tostring(where and where.galleryId))
  api(auth .. ' -X DELETE ' .. shquote(baseUrl .. '/api/lr/galleries/' .. dup.id))

  -- Visitor gets in with pw1; publishing again (same password) keeps their access.
  local jar = os.tmpname()
  local unlock = curl('-c ' .. shquote(jar) .. " -H 'Content-Type: application/json' -d '{\"password\":\"pw1\"}' " .. shquote(baseUrl .. '/api/g/' .. slug .. '/unlock'))
  check(unlock ~= nil, 'visitor unlocks with the password')
  curl('-X PUT -b ' .. shquote(jar) .. ' -c ' .. shquote(jar) .. ' ' .. shquote(baseUrl .. '/api/g/' .. slug .. '/photos/' .. p2 .. '/favorite'))
  publish(pc, { { file = jpeg1, remoteId = p2, meta = { title = 'Gallery two again' } } })
  local _, h = curl('-b ' .. shquote(jar) .. ' ' .. shquote(baseUrl .. '/api/g/' .. slug .. '/state'))
  check(h.status == 200, 'republishing with the same password keeps visitors in')

  -- Ratings: favorite counts reach Lightroom.
  local ratings = {}
  provider.getRatingsFromPublishedCollection(settings, { { remoteId = p1 }, { remoteId = p2 } }, function(t)
    -- Like Lightroom: the callback takes publishedPhoto and rating only; anything else is rejected
    -- ("In function ratings callback, invalid parameter ratingType").
    for k in pairs(t) do
      if k ~= 'publishedPhoto' and k ~= 'rating' then error('In function ratings callback, invalid parameter ' .. k) end
    end
    ratings[t.publishedPhoto.remoteId] = t.rating
  end)
  check(ratings[p2] == 1 and (ratings[p1] or 0) == 0, 'favorite counts arrive as ratings: ' .. tostring(ratings[p2]))

  -- Changing the password in the collection settings applies on save, and ends access.
  cs.password = 'pw2'
  provider.updateCollectionSettings(settings, { collectionSettings = cs, publishedCollection = pc, name = 'Harness Family' })
  _, h = curl('-b ' .. shquote(jar) .. ' ' .. shquote(baseUrl .. '/api/g/' .. slug .. '/state'))
  check(h.status == 401, 'changing the password on save locks out the old session')

  -- Comments on gallery photos sync both ways.
  check(provider.addCommentToPublishedPhoto(settings, p1, 'From Lightroom to the family') == true, 'comment posted on a gallery photo')
  local got
  provider.getCommentsFromPublishedCollection(settings, { { remoteId = p1 } }, function(t) got = t.comments end)
  check(got and got[1] and got[1].commentText == 'From Lightroom to the family', 'gallery comments read back')

  -- Collection settings dialog for a published gallery: type locked, link shown, New link works.
  local view = provider.viewForCollectionSettings(f, settings, { collectionSettings = cs, publishedCollection = pc, name = 'Harness Family' })
  local typeMenu = find(view, function(v) return v._kind == 'popup_menu' and v.value == 'type' end)
  check(typeMenu and typeMenu.enabled == false, 'type popup is locked once photos are published')
  check(cs.galleryUrl == pc.remoteUrl, 'dialog shows the gallery link')
  local newLink = find(view, function(v) return v._kind == 'push_button' and v.title == 'New link' end)
  check(newLink ~= nil, 'dialog has a New link button')
  local oldUrl = cs.galleryUrl
  newLink.action()
  check(cs.galleryUrl and cs.galleryUrl ~= oldUrl and cs.galleryUrl:find('/g/') ~= nil, 'New link replaces the gallery URL')
  _, h = curl(shquote(baseUrl .. '/api/g/' .. slug .. '/state'))
  check(h.status == 404, 'old link stops working')
  local newUrl = cs.galleryUrl
  provider.viewForCollectionSettings(f, settings, { collectionSettings = cs, publishedCollection = pc, name = 'Harness Family' })
  check(cs.galleryUrl == newUrl, 'reopening the settings still shows the new link, not the recorded old one')
  provider.goToPublishedCollection(settings, { publishedCollection = pc })
  check(_G.__lastOpened == newUrl, 'Go to Published Collection opens the new link: ' .. tostring(_G.__lastOpened))

  -- Removing a photo, then deleting the collection.
  local removed = {}
  provider.deletePhotosFromPublishedCollection(settings, { p2 }, function(rid) removed[#removed + 1] = rid end)
  check(removed[1] == p2, 'removing a gallery photo deletes it')
  pc.photos = { p1 }
  provider.deletePublishedCollection(settings, { publishedCollection = pc, collectionSettings = cs })
  st = api(auth .. ' ' .. shquote(baseUrl .. '/api/lr/galleries/' .. gid))
  check(st == 404, 'deleting the collection deletes the gallery')
  os.remove(jar)
end
