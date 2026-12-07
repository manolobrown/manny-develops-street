-- Photos published from the Lightroom Classic plugin. They join an existing
-- series (content/series.ts) after the frames that live in the repo.
create table if not exists photos (
  id            text primary key,              -- e.g. 'ad-14': series code + frame number
  series_slug   text not null,
  frame_no      int  not null,
  src           text not null,                 -- public Blob URL
  pathname      text not null,                 -- Blob pathname, for deleting
  width         int  not null,
  height        int  not null,
  blur_data_url text not null,
  alt           text not null,
  caption       text,
  place         text,
  year          text,
  published_at  timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (series_slug, frame_no)
);

create index if not exists photos_series_frame on photos (series_slug, frame_no);
