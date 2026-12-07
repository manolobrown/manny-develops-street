-- Site copy edited in /admin/site (about, contact & social, search). One row
-- per key; "content" holds only the fields that differ from the defaults in
-- lib/site-content-defaults.ts, so an empty table means the original text.

create table if not exists site_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
