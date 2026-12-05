-- "Most recent choice wins" between the site and Lightroom for a gallery's cover.
--   cover_source:      where the current cover was chosen ('lightroom' | 'site').
--   lr_cover_photo_id: the photo that has the "cover" keyword in Lightroom, as last
--                      reported. Republishing that same photo isn't a new choice;
--                      putting the keyword on a different photo is.
alter table galleries
  add column if not exists cover_source text check (cover_source in ('lightroom', 'site')),
  add column if not exists lr_cover_photo_id text references gallery_photos(id) on delete set null;

-- Covers set before this migration came from the Lightroom keyword.
update galleries set cover_source = 'lightroom', lr_cover_photo_id = cover_photo_id
where cover_photo_id is not null and cover_source is null;
