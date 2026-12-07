/*
 * Turns the raw Lightroom log (lr_events) into readable activity: one
 * publish of 40 photos is 40 requests, but one line on /admin/lightroom.
 * Pure: unit-tested in lr-group.test.ts.
 */

export type LrEvent = {
  id: number;
  at: string; // ISO
  action: string;
  ok: boolean;
  status: number;
  error: string | null;
  galleryId: string | null;
  galleryTitle: string | null;
  photoId: string | null;
  seriesSlug: string | null;
};

export type LrGroup = {
  key: string;
  action: string;
  ok: boolean;
  count: number;
  /** Newest and oldest event in the group. */
  last: string;
  first: string;
  galleryId: string | null;
  galleryTitle: string | null;
  seriesSlug: string | null;
  photoIds: string[];
  /** Distinct error messages, most recent first. */
  errors: string[];
};

/** Requests further apart than this start a new line. */
const GAP_MS = 15 * 60 * 1000;

/**
 * Groups events (newest first) into runs of the same action on the same
 * gallery or series with the same outcome, with no long pause inside a run.
 */
export function groupEvents(events: LrEvent[]): LrGroup[] {
  const groups: LrGroup[] = [];
  for (const e of events) {
    const g = groups.at(-1);
    const same =
      g &&
      g.action === e.action &&
      g.ok === e.ok &&
      g.galleryId === e.galleryId &&
      g.seriesSlug === e.seriesSlug &&
      Date.parse(g.first) - Date.parse(e.at) <= GAP_MS;
    if (same) {
      g.count++;
      g.first = e.at;
      if (e.photoId && !g.photoIds.includes(e.photoId)) g.photoIds.push(e.photoId);
      if (e.error && !g.errors.includes(e.error)) g.errors.push(e.error);
      if (!g.galleryTitle && e.galleryTitle) g.galleryTitle = e.galleryTitle;
    } else {
      groups.push({
        key: String(e.id),
        action: e.action,
        ok: e.ok,
        count: 1,
        last: e.at,
        first: e.at,
        galleryId: e.galleryId,
        galleryTitle: e.galleryTitle,
        seriesSlug: e.seriesSlug,
        photoIds: e.photoId ? [e.photoId] : [],
        errors: e.error ? [e.error] : [],
      });
    }
  }
  return groups;
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "Published 24 photos to “Thanksgiving 2026”", in the past tense, or what failed. */
export function describeGroup(g: LrGroup, seriesTitle?: string): string {
  const named = g.galleryTitle ? `“${g.galleryTitle}”` : seriesTitle ? `“${seriesTitle}”` : null;
  const where = named ?? "a gallery that’s since been deleted";
  const photos = n(g.photoIds.length || g.count, "photo");
  const times = g.count > 1 ? ` (${g.count} times)` : "";
  const done: Record<string, string> = {
    connection: `Lightroom connected${times}`,
    "gallery.create": `Created gallery ${where}`,
    "gallery.update": `Updated the settings of ${where}${times}`,
    "gallery.delete": named ? `Deleted gallery ${named}` : "Deleted a gallery",
    "gallery.new-link": `Made a new link for ${where}`,
    "gallery-photo.publish": `Published ${photos} to ${where}`,
    "gallery-photo.republish": `Republished ${photos} in ${where}`,
    "gallery-photo.delete": `Removed ${photos} from ${where}`,
    "photo.publish": `Published ${photos} to ${where}`,
    "photo.republish": `Republished ${photos} in ${where}`,
    "photo.delete": `Removed ${photos} from ${where}`,
    "comment.post": `Replied to ${n(g.count, "comment")}`,
  };
  const failed: Record<string, string> = {
    connection: "Lightroom couldn’t connect",
    "gallery.create": `Couldn’t create gallery ${where}`,
    "gallery.update": `Couldn’t update ${where}`,
    "gallery.delete": `Couldn’t delete ${where}`,
    "gallery.new-link": `Couldn’t make a new link for ${where}`,
    "gallery-photo.publish": `Couldn’t publish ${photos} to ${where}`,
    "gallery-photo.republish": `Couldn’t republish ${photos} in ${where}`,
    "gallery-photo.delete": `Couldn’t remove ${photos} from ${where}`,
    "photo.publish": `Couldn’t publish ${photos} to ${where}`,
    "photo.republish": `Couldn’t republish ${photos} in ${where}`,
    "photo.delete": `Couldn’t remove ${photos} from ${where}`,
    "comment.post": `Couldn’t post ${n(g.count, "reply", "replies")}`,
  };
  return (g.ok ? done : failed)[g.action] ?? `${g.action}${times}`;
}

/** "just now", "12 min ago", "3 h ago", "2 days ago". */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
