-- What the Lightroom plugin did, for /admin/lightroom: one row per
-- authenticated request to /api/lr (see lib/lr-log.ts). No foreign keys:
-- the log outlives deleted galleries and photos, so it keeps a title snapshot.

create table if not exists lr_events (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  action        text not null,            -- e.g. 'gallery-photo.publish' (LrAction in lib/lr-log.ts)
  method        text not null,
  path          text not null,
  status        int  not null,
  ok            boolean not null,
  error         text,                     -- the message the plugin was shown, when not ok
  duration_ms   int  not null,
  gallery_id    uuid,
  gallery_title text,
  photo_id      text,
  series_slug   text
);

create index if not exists lr_events_at on lr_events (at desc);
create index if not exists lr_events_errors on lr_events (at desc) where not ok;
