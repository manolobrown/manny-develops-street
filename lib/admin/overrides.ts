/*
 * Admin edits are stored as overrides next to the values Lightroom publishes
 * (db/migrations/009_admin_overrides.sql). Lightroom only ever writes the base
 * columns, so an edit made in the admin survives a republish until someone
 * reverts it. Pure functions: no database access, so they're unit-tested.
 */

export type Overrides = Record<string, unknown>;

/** Fields the admin may override on a photo (gallery or portfolio). */
export const PHOTO_FIELDS = ["alt", "caption", "place", "year"] as const;
export type PhotoField = (typeof PHOTO_FIELDS)[number];

/** Fields the admin may override on a gallery. `password` marks an admin-set password. */
export const GALLERY_FIELDS = ["title", "description", "allowDownloads", "showNames", "password"] as const;
export type GalleryField = (typeof GALLERY_FIELDS)[number];

/** The stored jsonb, made safe to read: anything that isn't a plain object counts as no overrides. */
export function readOverrides(raw: unknown): Overrides {
  if (typeof raw === "string") {
    try {
      return readOverrides(JSON.parse(raw));
    } catch {
      return {};
    }
  }
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Overrides) : {};
}

/**
 * The values to show: each allowed field that has an override replaces the
 * base value. Returns the merged record and the names of the edited fields.
 * Keys that aren't in `fields` are ignored, so stray data can't leak in.
 */
export function applyOverrides<T extends Record<string, unknown>>(
  base: T,
  raw: unknown,
  fields: readonly (keyof T & string)[],
): { value: T; edited: (keyof T & string)[] } {
  const overrides = readOverrides(raw);
  const value = { ...base };
  const edited: (keyof T & string)[] = [];
  for (const field of fields) {
    if (Object.hasOwn(overrides, field)) {
      value[field] = overrides[field] as T[typeof field];
      edited.push(field);
    }
  }
  return { value, edited };
}

/** Empty strings and undefined mean "no value", the way the database stores null. */
const norm = (v: unknown) => (v === undefined || v === "" ? null : v);

/**
 * The overrides after the admin saves `changes`. A field set back to its base
 * (Lightroom) value loses its override, so it follows Lightroom again.
 */
export function setOverrides(
  raw: unknown,
  base: Record<string, unknown>,
  changes: Record<string, unknown>,
  fields: readonly string[],
): Overrides {
  const next = { ...readOverrides(raw) };
  for (const [field, value] of Object.entries(changes)) {
    if (!fields.includes(field)) continue;
    if (norm(value) === norm(base[field])) delete next[field];
    else next[field] = norm(value);
  }
  return next;
}

/** "Revert to Lightroom" for one field. */
export function clearOverride(raw: unknown, field: string): Overrides {
  const next = { ...readOverrides(raw) };
  delete next[field];
  return next;
}
