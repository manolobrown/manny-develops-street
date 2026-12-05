import "server-only";
import { z } from "zod";
import { SITE } from "@/lib/site";
import type { GalleryWithSecret, PhotoInput } from "./db.ts";

/* Request parsing and response shapes for the plugin's /api/lr/galleries* routes. */

export const GalleryBody = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional().default(null),
  allowDownloads: z.boolean().optional().default(false),
  showNames: z.boolean().optional().default(false),
  /** Omitted: keep · null or "": remove · string: set. */
  password: z.string().max(200).nullable().optional(),
});

/** Normalises the password field: "" means remove. */
export function passwordChange(p: string | null | undefined): string | null | undefined {
  return p === "" ? null : p;
}

export const galleryUrl = (slug: string) => `${SITE}/g/${slug}`;

export function galleryResult(g: GalleryWithSecret) {
  return {
    id: g.id,
    slug: g.slug,
    url: galleryUrl(g.slug),
    title: g.title,
    description: g.description,
    allowDownloads: g.allowDownloads,
    showNames: g.showNames,
    hasPassword: g.hasPassword,
    coverPhotoId: g.coverPhotoId,
    coverSource: g.coverSource,
  };
}

const PhotoFields = z.object({
  alt: z.string().trim().max(500).optional().default(""),
  caption: z.string().trim().max(1000).optional().default(""),
  place: z.string().trim().max(200).optional().default(""),
  year: z.string().trim().regex(/^(\d{4})?$/).optional().default(""),
  capturedAt: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "capturedAt must be an ISO date"),
  /** "1": this photo is the gallery cover (keyword "cover" in Lightroom). "0": it isn't. Absent: unchanged. */
  cover: z.enum(["0", "1"]).optional(),
});

/** Metadata fields of a gallery photo upload, minus the image itself. */
export function parsePhotoFields(
  fields: Record<string, string>,
  fallbackAlt: string,
): (Omit<PhotoInput, "src" | "pathname" | "width" | "height" | "blurDataURL"> & { cover?: boolean }) | string {
  const parsed = PhotoFields.safeParse(fields);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
  const f = parsed.data;
  return {
    alt: f.alt || f.caption || fallbackAlt,
    caption: f.caption || null,
    place: f.place || null,
    year: f.year || null,
    capturedAt: f.capturedAt ? new Date(f.capturedAt).toISOString() : null,
    cover: f.cover === undefined ? undefined : f.cover === "1",
  };
}

export const photoUrl = (slug: string, photoId: string) => `${SITE}/g/${slug}/${photoId}`;

export const GALLERY_PHOTO_ID = /^gp[A-Za-z0-9]{14}$/;
