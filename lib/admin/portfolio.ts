import "server-only";
import { findSeries } from "@/content/series";
import { sql } from "@/lib/db";
import { frameId, nextFrameNumber, removeImage, storeImage } from "@/lib/lr";
import { uploadedBase, type UploadedRow } from "@/lib/photos-live";
import { clearOverride, PHOTO_FIELDS, setOverrides, type PhotoField } from "./overrides";

/*
 * Admin edits to portfolio frames published from Lightroom (the `photos`
 * table). Repo frames (content/series.ts) are edited in the codebase.
 */

/** Lightroom frame ids look like "ad-14": series code, frame number. */
export const FRAME_ID_RE = /^[a-z]{1,8}-\d{2,4}$/;

export async function savePortfolioOverrides(id: string, changes: Partial<Record<PhotoField, string | null>>): Promise<boolean> {
  const rows = (await sql()`select * from photos where id = ${id}`) as UploadedRow[];
  if (!rows[0]) return false;
  const next = setOverrides(rows[0].overrides, uploadedBase(rows[0]), changes, PHOTO_FIELDS);
  await sql()`update photos set overrides = ${JSON.stringify(next)}::jsonb, updated_at = now() where id = ${id}`;
  return true;
}

export async function revertPortfolioOverride(id: string, field: PhotoField): Promise<boolean> {
  const rows = (await sql()`select overrides from photos where id = ${id}`) as { overrides: unknown }[];
  if (!rows[0]) return false;
  await sql()`update photos set overrides = ${JSON.stringify(clearOverride(rows[0].overrides, field))}::jsonb where id = ${id}`;
  return true;
}

export async function setPortfolioHidden(ids: string[], hidden: boolean): Promise<void> {
  if (!ids.length) return;
  await sql()`update photos set hidden = ${hidden}, updated_at = now() where id = any(${ids})`;
}

/** Deletes frames; returns their Blob pathnames. Comments on them go too. */
export async function deletePortfolioPhotos(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = (await sql()`delete from photos where id = any(${ids}) returning pathname`) as { pathname: string }[];
  await sql()`delete from comments where photo_id = any(${ids})`;
  return rows.map((r) => r.pathname);
}

/**
 * Adds a frame uploaded in the admin to a series, numbered like a Lightroom
 * publish (nextFrameNumber never reuses a number). Retries if two uploads
 * race for the same number.
 */
export async function insertPortfolioFrame(
  slug: string,
  file: Buffer,
  info: { width: number; height: number; blurDataURL: string },
  year: string | null,
): Promise<string> {
  const series = findSeries(slug);
  if (!series) throw new Error(`unknown series ${slug}`);
  for (let attempt = 0; attempt < 3; attempt++) {
    const frameNo = await nextFrameNumber(slug);
    const id = frameId(slug, frameNo);
    const label = `${series.code}·${String(frameNo).padStart(2, "0")}`;
    const blob = await storeImage(`work/${slug}`, id, file);
    try {
      await sql()`
        insert into photos (id, series_slug, frame_no, src, pathname, width, height, blur_data_url, alt, caption, place, year)
        values (${id}, ${slug}, ${frameNo}, ${blob.url}, ${blob.pathname}, ${info.width}, ${info.height},
                ${info.blurDataURL}, ${`${series.title}, frame ${label}`}, null, null, ${year})
      `;
      return id;
    } catch (err) {
      await removeImage(blob.pathname);
      if (!(err instanceof Error && /duplicate key|unique/i.test(err.message))) throw err;
    }
  }
  throw new Error("Couldn't allocate a frame number; try again.");
}
