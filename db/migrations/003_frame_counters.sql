-- Last frame number handed out per series, so a frame number is never reused
-- after a photo is removed (old links and comments must not point at a new photo).
create table if not exists series_counters (
  series_slug text primary key,
  last_frame  int  not null
);
