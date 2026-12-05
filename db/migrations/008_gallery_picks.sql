-- "Send my picks to Manuel": each time a visitor sends their favorites.
-- Kept as a log (not just a timestamp) for the admin page and the send limit.
create table if not exists gallery_picks (
  id         uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references galleries(id) on delete cascade,
  visitor_id text not null references gallery_visitors(id) on delete cascade,
  photo_ids  text[] not null,
  created_at timestamptz not null default now()
);
create index if not exists gallery_picks_visitor_created on gallery_picks (visitor_id, created_at);
