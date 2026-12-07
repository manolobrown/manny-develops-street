import "server-only";
import { NextResponse } from "next/server";
import { requireGallery, type GalleryContext } from "./access.ts";
import { galleryPhoto, type GalleryPhoto } from "./db.ts";

/** Gallery access plus a photo that belongs to that gallery, or a 401/404 response. */
export async function requireGalleryPhoto(
  slug: string,
  photoId: string,
): Promise<(GalleryContext & { photo: GalleryPhoto }) | NextResponse> {
  const g = await requireGallery(slug);
  if (g instanceof NextResponse) return g;
  const photo = await galleryPhoto(photoId);
  if (!photo || photo.galleryId !== g.gallery.id) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return { ...g, photo };
}
