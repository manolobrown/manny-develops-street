-- Visitor comments on photos. Held as 'pending' until approved.
create extension if not exists pgcrypto;

create table if not exists comments (
  id          uuid primary key default gen_random_uuid(),
  photo_id    text not null,                -- Photo.id, e.g. 'ttg-07'
  name        text not null,
  email       text,                         -- optional, never shown publicly
  body        text not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  source      text not null default 'web' check (source in ('web', 'lightroom')),
  ip_hash     text,                         -- HMAC of the client IP, for rate limiting only
  created_at  timestamptz not null default now(),
  approved_at timestamptz
);

create index if not exists comments_photo_status_created on comments (photo_id, status, created_at);
create index if not exists comments_ip_created on comments (ip_hash, created_at);
