import "server-only";
import type { Metadata } from "next";
import type { GalleryPhoto, GalleryWithSecret } from "./db.ts";

/**
 * Link previews for a gallery page: the title always; a photo only when the
 * gallery has no password. Never the description or visitor names.
 */
export function galleryMetadata(gallery: GalleryWithSecret, photo: GalleryPhoto | undefined, title = gallery.title): Metadata {
  const image = !gallery.hasPassword && photo ? [{ url: photo.src, width: photo.width, height: photo.height }] : undefined;
  return {
    title,
    description: null,
    openGraph: { type: "website", siteName: "Manuel Peña", title, ...(image ? { images: image } : {}) },
    twitter: { card: image ? "summary_large_image" : "summary", title, ...(image ? { images: image } : {}) },
  };
}
