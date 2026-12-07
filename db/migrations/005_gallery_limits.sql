-- Abuse limits for shared galleries: failed password tries, and favorites /
-- new visitors per IP (IP stored only as an HMAC, like comments).

create table if not exists gallery_unlock_failures (
  gallery_id uuid not null references galleries(id) on delete cascade,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index if not exists gallery_unlock_failures_lookup on gallery_unlock_failures (gallery_id, ip_hash, created_at);

alter table gallery_visitors add column if not exists ip_hash text;
create index if not exists gallery_visitors_ip_created on gallery_visitors (ip_hash, created_at);

alter table gallery_favorites add column if not exists ip_hash text;
create index if not exists gallery_favorites_ip_created on gallery_favorites (ip_hash, created_at);
