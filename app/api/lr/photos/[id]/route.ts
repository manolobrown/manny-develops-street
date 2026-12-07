import { findSeries } from "@/content/series";
import { sql } from "@/lib/db";
import {
  altText,
  getUploaded,
  imageInfo,
  jsonError,
  publishedResult,
  readUpload,
  refreshPages,
  removeImage,
  requireToken,
  storeImage,
  toPhoto,
} from "@/lib/lr";
import type { UploadedRow } from "@/lib/photos-live";
import { withLrLog } from "@/lib/lr-log";

/**
 * Republish: replace the image and metadata of a frame published earlier.
 * (POST, not PUT: Lightroom's LrHttp can only send multipart bodies by POST.)
 */
async function post(request: Request, ctx: RouteContext<"/api/lr/photos/[id]">) {
  const denied = requireToken(request);
  if (denied) return denied;
  const { id } = await ctx.params;

  const existing = await getUploaded(id);
  if (!existing) return jsonError("not_found", 404, `Frame ${id} isn't on the site any more. Remove it from the collection and publish it again.`);

  const upload = await readUpload(request);
  if (upload instanceof Response) return upload;
  const { file, fields } = upload;
  if (fields.series !== existing.series_slug) {
    return jsonError("series_mismatch", 409, `Frame ${id} belongs to ${existing.series_slug}; it can't move series.`);
  }
  const series = findSeries(existing.series_slug)!;

  const info = await imageInfo(file);
  if (!info) return jsonError("bad_image", 400, "The upload isn't a readable JPEG.");

  const blob = await storeImage(`work/${series.slug}`, id, file);
  const label = `${series.code}·${String(existing.frame_no).padStart(2, "0")}`;
  const rows = (await sql()`
    update photos set
      src = ${blob.url}, pathname = ${blob.pathname}, width = ${info.width}, height = ${info.height},
      blur_data_url = ${info.blurDataURL}, alt = ${altText(fields, label, series.title)},
      caption = ${fields.caption || null}, place = ${fields.place || null}, year = ${fields.year || null},
      updated_at = now()
    where id = ${id}
    returning *
  `) as UploadedRow[];
  await removeImage(existing.pathname);
  refreshPages();
  return Response.json(publishedResult(toPhoto(rows[0])));
}

/** Remove a frame from the site (Lightroom: remove from the published collection). */
async function remove(request: Request, ctx: RouteContext<"/api/lr/photos/[id]">) {
  const denied = requireToken(request);
  if (denied) return denied;
  const { id } = await ctx.params;

  const existing = await getUploaded(id);
  // Already gone counts as success, so Lightroom can finish its delete.
  if (!existing) return Response.json({ ok: true, id, existed: false });
  await sql()`delete from photos where id = ${id}`;
  await removeImage(existing.pathname);
  refreshPages();
  return Response.json({ ok: true, id, existed: true });
}

// Every call is recorded for /admin/lightroom.
export const POST = withLrLog("photo.republish", post);
export const DELETE = withLrLog("photo.delete", remove);
