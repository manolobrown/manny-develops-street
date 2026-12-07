import "server-only";
import sharp from "sharp";
import { imageInfo, removeImage } from "@/lib/lr";
import { exifCaptureTime, isStagingBlob } from "./upload-rules";

/** Long edge of photos uploaded in the admin, the same size as a Lightroom export for the web. */
const LONG_EDGE = 3000;

export type ProcessedUpload = {
  file: Buffer;
  info: { width: number; height: number; blurDataURL: string };
  capturedAt: string | null;
};

/**
 * Turns a browser upload in the staging folder into a web JPEG: upright,
 * at most LONG_EDGE on the long side, no EXIF (that drops GPS location).
 * The staging file is deleted either way.
 */
export async function processStagedUpload(url: string, pathname: string): Promise<ProcessedUpload | string> {
  if (!isStagingBlob(url, pathname)) return "That upload isn't in the staging folder.";
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return `Couldn't read the upload (${res.status}).`;
    const original = Buffer.from(await res.arrayBuffer());

    let meta;
    try {
      meta = await sharp(original).metadata();
    } catch {
      return "That file isn't an image this site can read.";
    }
    const file = await sharp(original)
      .rotate()
      .resize({ width: LONG_EDGE, height: LONG_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
    const info = await imageInfo(file);
    if (!info) return "That file isn't an image this site can read.";
    return { file, info, capturedAt: exifCaptureTime(meta.exif) };
  } finally {
    await removeImage(pathname);
  }
}
