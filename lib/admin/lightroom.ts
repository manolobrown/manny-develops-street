import "server-only";
import { sql } from "@/lib/db";
import type { LrEvent } from "./lr-group";

/* Read side of the Lightroom log (lib/lr-log.ts) for /admin/lightroom and the dashboard. */

type Row = {
  id: string | number;
  at: string | Date;
  action: string;
  ok: boolean;
  status: number;
  error: string | null;
  gallery_id: string | null;
  gallery_title: string | null;
  photo_id: string | null;
  series_slug: string | null;
};

/** Events of the last `days`, newest first. Gallery names are current where the gallery still exists. */
export async function recentLrEvents({ days = 30, errorsOnly = false, limit = 1500 } = {}): Promise<LrEvent[]> {
  const rows = (await sql()`
    select e.id, e.at, e.action, e.ok, e.status, e.error, e.gallery_id, coalesce(g.title, e.gallery_title) as gallery_title,
      e.photo_id, e.series_slug
    from lr_events e left join galleries g on g.id = e.gallery_id
    where e.at > now() - make_interval(days => ${days}) and (${!errorsOnly} or not e.ok)
    order by e.at desc, e.id desc
    limit ${limit}
  `) as Row[];
  return rows.map((r) => ({
    id: Number(r.id),
    at: new Date(r.at).toISOString(),
    action: r.action,
    ok: r.ok,
    status: r.status,
    error: r.error,
    galleryId: r.gallery_id,
    galleryTitle: r.gallery_title,
    photoId: r.photo_id,
    seriesSlug: r.series_slug,
  }));
}

export type LrStatus = {
  lastContact: string | null;
  lastPublish: string | null;
  published7d: number;
  errors7d: number;
};

export async function lrStatus(): Promise<LrStatus> {
  const [r] = (await sql()`
    select
      (select max(at) from lr_events where ok) as last_contact,
      (select max(at) from lr_events where ok and action like '%publish') as last_publish,
      (select count(*)::int from lr_events where ok and action like '%photo.publish' and at > now() - interval '7 days') as published,
      (select count(*)::int from lr_events where not ok and at > now() - interval '7 days') as errors
  `) as { last_contact: string | Date | null; last_publish: string | Date | null; published: number; errors: number }[];
  const iso = (v: string | Date | null) => (v ? new Date(v).toISOString() : null);
  return { lastContact: iso(r.last_contact), lastPublish: iso(r.last_publish), published7d: r.published, errors7d: r.errors };
}

/** Errors in the last week, for the sidebar badge. Zero if the log can't be read. */
export async function lrErrorCount(): Promise<number> {
  try {
    const [r] = (await sql()`select count(*)::int as n from lr_events where not ok and at > now() - interval '7 days'`) as { n: number }[];
    return r.n;
  } catch {
    return 0;
  }
}

export type Thumb = { src: string; width: number; height: number; blurDataURL: string };

/** Current images for photo ids from the log (gallery photos and portfolio frames); deleted ones are absent. */
export async function thumbsFor(photoIds: string[]): Promise<Record<string, Thumb>> {
  if (!photoIds.length) return {};
  const rows = (await sql()`
    select id, src, width, height, blur_data_url from gallery_photos where id = any(${photoIds})
    union all
    select id, src, width, height, blur_data_url from photos where id = any(${photoIds})
  `) as { id: string; src: string; width: number; height: number; blur_data_url: string }[];
  return Object.fromEntries(rows.map((r) => [r.id, { src: r.src, width: r.width, height: r.height, blurDataURL: r.blur_data_url }]));
}

/** Which of these galleries still exist, so the log only links to live ones. */
export async function existingGalleries(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = (await sql()`select id from galleries where id = any(${ids}::uuid[])`) as { id: string }[];
  return new Set(rows.map((r) => r.id));
}
