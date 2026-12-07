-- Admin edits that survive a Lightroom republish.
--
-- Lightroom keeps writing the base columns (title, alt, caption, ...). Values
-- changed in the admin go in `overrides` instead, keyed by field name, and
-- win when the row is read. Removing a key ("Revert to Lightroom") brings the
-- Lightroom value back. See lib/admin/overrides.ts.

alter table galleries
  add column if not exists overrides jsonb not null default '{}';

alter table gallery_photos
  add column if not exists overrides jsonb not null default '{}',
  -- Hidden photos stay in the admin but not on the shared gallery.
  add column if not exists hidden boolean not null default false,
  -- Manual order from the admin; null = after the ordered ones, by capture time.
  add column if not exists sort_order int;

alter table photos
  add column if not exists overrides jsonb not null default '{}',
  add column if not exists hidden boolean not null default false;
