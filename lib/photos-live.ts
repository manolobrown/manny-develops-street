import "server-only";
import { SERIES, findSeries } from "@/content/series";
import { applyOverrides, PHOTO_FIELDS, type PhotoField } from "@/lib/admin/overrides";
import { sql } from "@/lib/db";
import { getSeriesPhotos, type Photo } from "@/lib/photos";

/*
 * Repo photos (content/series.ts) plus photos published from Lightroom
 * (the `photos` table). Uploaded frames follow the repo frames of their
 * series, in frame-number order. Use these on the server wherever a page
 * lists or looks up frames; lib/photos.ts stays the static, repo-only source.
 */

export type UploadedRow = {
  id: string;
  series_slug: string;
  frame_no: number;
  src: string;
  pathname: string;
  width: number;
  height: number;
  blur_data_url: string;
  alt: string;
  caption: string | null;
  place: string | null;
  year: string | null;
  updated_at: string | Date;
  /** Admin edits (lib/admin/overrides.ts) and visibility; absent on old rows. */
  overrides?: unknown;
  hidden?: boolean;
};

/** A Lightroom frame's own values for the fields the admin can override. */
export const uploadedBase = (r: UploadedRow) => ({ alt: r.alt, caption: r.caption, place: r.place, year: r.year });

/** Which fields of a Lightroom frame were changed in the admin. */
export const editedFields = (r: UploadedRow): PhotoField[] => applyOverrides(uploadedBase(r), r.overrides, PHOTO_FIELDS).edited;

export function rowToPhoto(r: UploadedRow, index: number): Photo {
  const series = findSeries(r.series_slug);
  const nn = String(r.frame_no).padStart(2, "0");
  const { value } = applyOverrides(uploadedBase(r), r.overrides, PHOTO_FIELDS);
  return {
    id: r.id,
    label: `${series?.code ?? r.id.split("-")[0].toUpperCase()}·${nn}`,
    src: r.src,
    width: r.width,
    height: r.height,
    blurDataURL: r.blur_data_url,
    modified: new Date(r.updated_at).toISOString().slice(0, 10),
    alt: value.alt ?? "",
    caption: value.caption ?? undefined,
    place: value.place ?? undefined,
    year: value.year ?? undefined,
    seriesSlug: r.series_slug,
    seriesTitle: series?.title ?? r.series_slug,
    index,
  };
}

/**
 * Uploaded rows, grouped by series. If the database can't be reached the
 * site still renders its repo photos rather than failing the page.
 */
async function uploadedBySeries({ includeHidden = false } = {}): Promise<Map<string, UploadedRow[]>> {
  const map = new Map<string, UploadedRow[]>();
  if (!process.env.DATABASE_URL) return map;
  try {
    const rows = (await sql()`
      select id, series_slug, frame_no, src, pathname, width, height, blur_data_url, alt, caption, place, year, updated_at,
        overrides, hidden
      from photos where ${includeHidden} or not hidden
      order by series_slug, frame_no
    `) as UploadedRow[];
    for (const r of rows) {
      const list = map.get(r.series_slug) ?? [];
      list.push(r);
      map.set(r.series_slug, list);
    }
  } catch (err) {
    console.error("[photos] could not load uploaded photos; showing repo photos only", err);
  }
  return map;
}

function merge(slug: string, uploaded: UploadedRow[] = []): Photo[] {
  const repo = getSeriesPhotos(slug);
  return [...repo, ...uploaded.map((r, i) => rowToPhoto(r, repo.length + i))];
}

export async function getSeriesPhotosLive(slug: string): Promise<Photo[]> {
  const all = await uploadedBySeries();
  return merge(slug, all.get(slug));
}

export async function getAllPhotosLive(): Promise<Photo[]> {
  const all = await uploadedBySeries();
  return SERIES.flatMap((s) => merge(s.slug, all.get(s.slug)));
}

export async function findPhotoLive(slug: string, id: string): Promise<Photo | undefined> {
  return (await getSeriesPhotosLive(slug)).find((p) => p.id === id);
}

export async function findPhotoByIdLive(id: string): Promise<Photo | undefined> {
  return (await getAllPhotosLive()).find((p) => p.id === id);
}

/** Absolute URL for an image src that may be a site path or a Blob URL. */
export function absoluteSrc(src: string, site: string): string {
  return /^https?:\/\//.test(src) ? src : `${site}${src}`;
}

/**
 * The admin's view of a series: repo frames (read-only, they live in the
 * codebase) then every Lightroom frame, hidden ones included.
 */
export async function adminSeriesPhotos(slug: string) {
  const repo = getSeriesPhotos(slug).map((p) => ({ ...p, source: "repo" as const, hidden: false, edited: [] as PhotoField[] }));
  const rows = (await uploadedBySeries({ includeHidden: true })).get(slug) ?? [];
  const live = rows.map((r, i) => ({
    ...rowToPhoto(r, repo.length + i),
    source: "lightroom" as const,
    hidden: !!r.hidden,
    edited: editedFields(r),
    base: uploadedBase(r),
  }));
  return [...repo, ...live];
}
