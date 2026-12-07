import "server-only";
import { timingSafeEqual } from "node:crypto";
import { del, put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import sharp, { type Metadata as SharpMetadata } from "sharp";
import { z } from "zod";
import { findSeries } from "@/content/series";
import { sql } from "@/lib/db";
import { getSeriesPhotos, type Photo } from "@/lib/photos";
import { rowToPhoto, type UploadedRow } from "@/lib/photos-live";
import { SITE } from "@/lib/site";

/*
 * Server side of the Lightroom Classic publish plugin (lightroom/).
 * Every /api/lr route calls requireToken() first.
 */

/** Vercel Functions reject request bodies over 4.5 MB; leave room for the form fields. */
export const MAX_UPLOAD_BYTES = 4.4 * 1024 * 1024;

export function requireToken(request: Request): Response | null {
  const expected = process.env.LR_PUBLISH_TOKEN;
  if (!expected) return Response.json({ error: "publishing_not_configured" }, { status: 503 });
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export const jsonError = (error: string, status: number, message?: string) =>
  Response.json({ error, message: message ?? error }, { status });

const Fields = z.object({
  series: z.string().trim().min(1),
  alt: z.string().trim().max(500).optional().default(""),
  caption: z.string().trim().max(1000).optional().default(""),
  place: z.string().trim().max(200).optional().default(""),
  year: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "year must be four digits")
    .optional()
    .default(""),
});

export type UploadInput = { file: Buffer; fields: z.infer<typeof Fields> };

const TOO_LARGE = "The exported JPEG is over 4.4 MB. Lower the quality or size in the plugin settings.";

/** Reads a multipart upload from the plugin and checks its size. Returns the file and the form, or a Response. */
export async function readImageUpload(request: Request): Promise<{ file: Buffer; form: FormData } | Response> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_UPLOAD_BYTES) return jsonError("too_large", 413, TOO_LARGE);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("bad_request", 400, "Expected a multipart/form-data upload.");
  }
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return jsonError("bad_request", 400, "Missing the photo file.");
  if (file.size > MAX_UPLOAD_BYTES) return jsonError("too_large", 413, TOO_LARGE);
  return { file: Buffer.from(await file.arrayBuffer()), form };
}

/** The string fields of a multipart form. */
export const formFields = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

/** A portfolio upload: image plus series metadata. */
export async function readUpload(request: Request): Promise<UploadInput | Response> {
  const upload = await readImageUpload(request);
  if (upload instanceof Response) return upload;
  const parsed = Fields.safeParse(formFields(upload.form));
  if (!parsed.success) return jsonError("bad_request", 400, parsed.error.issues.map((i) => `${i.path}: ${i.message}`).join("; "));
  if (!findSeries(parsed.data.series)) return jsonError("unknown_series", 400, `There is no series "${parsed.data.series}".`);
  return { file: upload.file, fields: parsed.data };
}

/** Size and blur placeholder, the same way scripts/build-photos.mjs does it for repo photos. */
export async function imageInfo(file: Buffer) {
  let meta: SharpMetadata;
  try {
    meta = await sharp(file).rotate().metadata();
  } catch {
    return null;
  }
  if (meta.format !== "jpeg" || !meta.width || !meta.height) return null;
  // metadata() reports the stored size; swap for EXIF orientations 5–8 (rotated 90°).
  const rotated = (meta.orientation ?? 1) >= 5;
  const blur = await sharp(file).rotate().resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer();
  return {
    width: rotated ? meta.height : meta.width,
    height: rotated ? meta.width : meta.height,
    blurDataURL: `data:image/webp;base64,${blur.toString("base64")}`,
  };
}

/** Stores a JPEG at `<prefix>/<id>-<random>.jpg`, e.g. prefix "work/after-dark" or "galleries/<galleryId>". */
export async function storeImage(prefix: string, id: string, file: Buffer) {
  return put(`${prefix}/${id}.jpg`, file, {
    access: "public",
    // A new URL on every republish, so CDN and browser caches never serve the old edit.
    addRandomSuffix: true,
    contentType: "image/jpeg",
    cacheControlMaxAge: 60 * 60 * 24 * 365,
  });
}

export async function removeImage(pathname: string) {
  try {
    await del(pathname);
  } catch (err) {
    console.error("[lr] could not delete blob", pathname, err);
  }
}

/**
 * Claims the next frame number in a series: after every repo frame and every
 * number ever handed out (series_counters), so numbers are never reused.
 * The upsert is atomic, so concurrent publishes get different numbers.
 */
export async function nextFrameNumber(slug: string): Promise<number> {
  const repoMax = getSeriesPhotos(slug).reduce((m, p) => Math.max(m, Number(p.id.split("-").pop()) || 0), 0);
  const rows = (await sql()`
    insert into series_counters (series_slug, last_frame)
    values (
      ${slug},
      greatest(${repoMax}, (select coalesce(max(frame_no), 0) from photos where series_slug = ${slug})) + 1
    )
    on conflict (series_slug) do update
      set last_frame = greatest(series_counters.last_frame, excluded.last_frame - 1) + 1
    returning last_frame
  `) as { last_frame: number }[];
  return rows[0].last_frame;
}

export function frameId(slug: string, frameNo: number): string {
  const series = findSeries(slug);
  if (!series) throw new Error(`unknown series ${slug}`);
  return `${series.code.toLowerCase()}-${String(frameNo).padStart(2, "0")}`;
}

export async function getUploaded(id: string): Promise<UploadedRow | null> {
  const rows = (await sql()`select * from photos where id = ${id}`) as UploadedRow[];
  return rows[0] ?? null;
}

/** Alt text is required on the site; fall back to the caption, then the frame label. */
export function altText(fields: UploadInput["fields"], label: string, seriesTitle: string): string {
  return fields.alt || fields.caption || `${seriesTitle}, frame ${label}`;
}

/** What the plugin records against the published photo. */
export function publishedResult(photo: Photo) {
  return { id: photo.id, url: `${SITE}/work/${photo.seriesSlug}/${photo.id}`, src: photo.src };
}

export function toPhoto(row: UploadedRow): Photo {
  return rowToPhoto(row, 0);
}

/** Refresh every page that lists frames (home, work index, series, frames, sitemap). */
export function refreshPages() {
  revalidatePath("/", "layout");
}
