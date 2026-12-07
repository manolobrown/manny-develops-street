/** Replaces a shared-gallery path (/g/<slug>[/<photo>]) with /g/[gallery], keeping any query or hash. */
export function redactGalleryPath(url: string): string {
  return url.replace(/\/g\/[^/?#]+(?:\/[^?#]*)?/, "/g/[gallery]");
}
