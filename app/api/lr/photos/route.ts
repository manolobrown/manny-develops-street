import { findSeries } from "@/content/series";
import { sql } from "@/lib/db";
import {
  altText,
  frameId,
  imageInfo,
  jsonError,
  nextFrameNumber,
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

/** Publish a new frame from Lightroom into an existing series. */
async function post(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;

  const upload = await readUpload(request);
  if (upload instanceof Response) return upload;
  const { file, fields } = upload;
  const series = findSeries(fields.series)!;

  const info = await imageInfo(file);
  if (!info) return jsonError("bad_image", 400, "The upload isn't a readable JPEG.");

  // Two publishes into one series at once can race for a frame number; retry on the unique constraint.
  for (let attempt = 0; attempt < 3; attempt++) {
    const frameNo = await nextFrameNumber(series.slug);
    const id = frameId(series.slug, frameNo);
    const label = `${series.code}·${String(frameNo).padStart(2, "0")}`;
    const blob = await storeImage(`work/${series.slug}`, id, file);
    try {
      const rows = (await sql()`
        insert into photos (id, series_slug, frame_no, src, pathname, width, height, blur_data_url, alt, caption, place, year)
        values (${id}, ${series.slug}, ${frameNo}, ${blob.url}, ${blob.pathname}, ${info.width}, ${info.height},
                ${info.blurDataURL}, ${altText(fields, label, series.title)}, ${fields.caption || null},
                ${fields.place || null}, ${fields.year || null})
        returning *
      `) as UploadedRow[];
      refreshPages();
      return Response.json(publishedResult(toPhoto(rows[0])), { status: 201 });
    } catch (err) {
      await removeImage(blob.pathname);
      const unique = err instanceof Error && /duplicate key|unique/i.test(err.message);
      if (!unique) throw err;
    }
  }
  return jsonError("conflict", 409, "Couldn't allocate a frame number; publish again.");
}

// Every call is recorded for /admin/lightroom.
export const POST = withLrLog("photo.publish", post);
