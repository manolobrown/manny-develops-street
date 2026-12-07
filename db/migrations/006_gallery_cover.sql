-- A gallery's cover photo: used for link previews. Set from Lightroom by giving
-- one photo the keyword "cover". Falls back to the first photo when null.
alter table galleries
  add column if not exists cover_photo_id text references gallery_photos(id) on delete set null;
