-- Shared galleries: private, link-shared sets of photos, separate from the portfolio.

create table if not exists galleries (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,             -- secret URL part: /g/<slug>; replaced by "New link"
  title           text not null,
  description     text,
  allow_downloads boolean not null default false,
  show_names      boolean not null default false,   -- visitors see who favorited
  password_hash   text,                             -- scrypt; null = no password
  access_version  int not null default 1,           -- bumped on every password change; ends access cookies
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists gallery_photos (
  id            text primary key,                   -- 'gp' + 14 base62
  gallery_id    uuid not null references galleries(id) on delete cascade,
  src           text not null,
  pathname      text not null,
  width         int  not null,
  height        int  not null,
  blur_data_url text not null,
  alt           text not null,
  caption       text,
  place         text,
  year          text,
  captured_at   timestamptz,
  published_at  timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists gallery_photos_order on gallery_photos (gallery_id, captured_at, published_at);

create table if not exists gallery_visitors (
  id           text primary key,
  gallery_id   uuid not null references galleries(id) on delete cascade,
  name         text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists gallery_visitors_gallery on gallery_visitors (gallery_id);

create table if not exists gallery_favorites (
  photo_id   text not null references gallery_photos(id) on delete cascade,
  visitor_id text not null references gallery_visitors(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, visitor_id)
);
create index if not exists gallery_favorites_visitor_created on gallery_favorites (visitor_id, created_at);

-- Gallery comments live in `comments` with source 'gallery', approved immediately.
alter table comments add column if not exists visitor_id text;
alter table comments drop constraint if exists comments_source_check;
alter table comments add constraint comments_source_check check (source in ('web', 'lightroom', 'gallery'));
create index if not exists comments_visitor_created on comments (visitor_id, created_at);
