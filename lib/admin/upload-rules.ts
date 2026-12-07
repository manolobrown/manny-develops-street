/*
 * Shared by the browser (upload) and the server (token route, finalize).
 * Pure: no server-only imports, so the client bundle can use it.
 */

/** Browser uploads land here first; finalizeUpload moves them into place and deletes these. */
export const STAGING_PREFIX = "admin-uploads";

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/tiff"];

/** Is this a staging file in our public Blob store? Guards the server's fetch against arbitrary URLs. */
export function isStagingBlob(url: string, pathname: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return (
    u.protocol === "https:" &&
    u.hostname.endsWith(".public.blob.vercel-storage.com") &&
    pathname.startsWith(`${STAGING_PREFIX}/`) &&
    !pathname.includes("..") &&
    decodeURIComponent(u.pathname) === `/${pathname}`
  );
}

/**
 * Capture time from raw EXIF bytes: the earliest "YYYY:MM:DD HH:MM:SS" in
 * them (DateTimeOriginal, which is never later than DateTime). Null if none.
 */
export function exifCaptureTime(exif: Uint8Array | undefined): string | null {
  if (!exif) return null;
  const text = new TextDecoder("latin1").decode(exif);
  const stamps = [...text.matchAll(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/g)]
    .map((m) => `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`)
    .filter((s) => !s.startsWith("0000") && !Number.isNaN(Date.parse(s)))
    .sort();
  return stamps[0] ?? null;
}
