"use server";

import { requireAdmin } from "@/lib/admin/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GALLERY_FIELDS, PHOTO_FIELDS, type GalleryField, type PhotoField } from "@/lib/admin/overrides";
import { processStagedUpload } from "@/lib/admin/upload";
import { deleteComment, UUID_RE } from "@/lib/comments";
import {
  deleteGalleryPhoto,
  galleriesOfPhotos,
  galleryById,
  insertGalleryPhoto,
  moveGalleryPhoto,
  reorderGalleryPhotos,
  revertGalleryOverride,
  revertPhotoOverride,
  rotateSlug,
  saveGalleryOverrides,
  savePhotoOverrides,
  setAdminPassword,
  setPhotosHidden,
  setSiteCover,
  upsertGallery,
} from "@/lib/galleries/db";
import { randomToken } from "@/lib/galleries/tokens";
import { removeImage, storeImage } from "@/lib/lr";

/*
 * Server actions for the admin gallery pages. Each one checks the admin
 * session first (requireAdmin): proxy.ts only looks for a session cookie.
 * Every id is format-checked before it reaches a query.
 */

export type ActionResult = { ok: true } | { ok: false; error: string };

const PHOTO_ID_RE = /^gp[A-Za-z0-9]{14}$/;
const ok: ActionResult = { ok: true };
const fail = (error: string): ActionResult => ({ ok: false, error });

function photoIds(ids: unknown): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 2000) return null;
  return ids.every((id) => typeof id === "string" && PHOTO_ID_RE.test(id)) ? (ids as string[]) : null;
}

/** Fresh admin pages and shared-gallery pages after a change. */
function refresh(galleries: { id: string; slug: string }[]) {
  revalidatePath("/admin", "layout");
  for (const g of galleries) revalidatePath(`/g/${g.slug}`, "layout");
}

async function refreshGallery(id: string) {
  const g = await galleryById(id);
  refresh(g ? [g] : []);
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : null);

// ── Photos ──────────────────────────────────────────────────────────────

export async function savePhoto(photoId: string, changes: Partial<Record<PhotoField, string | null>>): Promise<ActionResult> {
  await requireAdmin();
  if (!PHOTO_ID_RE.test(photoId)) return fail("Unknown photo.");
  const limits: Record<PhotoField, number> = { alt: 500, caption: 1000, place: 200, year: 4 };
  const tidy: Partial<Record<PhotoField, string | null>> = {};
  for (const field of PHOTO_FIELDS) {
    if (!(field in changes)) continue;
    tidy[field] = clean(changes[field], limits[field]) || null;
  }
  if (tidy.year && !/^\d{4}$/.test(tidy.year)) return fail("Year must be four digits, like 2024.");
  if ("alt" in tidy && !tidy.alt) return fail("Alt text can’t be empty: it’s what screen readers say instead of the photo.");
  if (!(await savePhotoOverrides(photoId, tidy))) return fail("That photo is gone. Reload the page.");
  refresh(await galleriesOfPhotos([photoId]));
  return ok;
}

export async function revertPhotoField(photoId: string, field: PhotoField): Promise<ActionResult> {
  await requireAdmin();
  if (!PHOTO_ID_RE.test(photoId) || !PHOTO_FIELDS.includes(field)) return fail("Unknown photo.");
  if (!(await revertPhotoOverride(photoId, field))) return fail("That photo is gone. Reload the page.");
  refresh(await galleriesOfPhotos([photoId]));
  return ok;
}

export async function setHidden(ids: string[], hidden: boolean): Promise<ActionResult> {
  await requireAdmin();
  const valid = photoIds(ids);
  if (!valid) return fail("Nothing selected.");
  await setPhotosHidden(valid, !!hidden);
  refresh(await galleriesOfPhotos(valid));
  return ok;
}

export async function reorder(galleryId: string, ids: string[]): Promise<ActionResult> {
  await requireAdmin();
  const valid = photoIds(ids);
  if (!UUID_RE.test(galleryId) || !valid) return fail("Couldn’t save the order.");
  await reorderGalleryPhotos(galleryId, valid);
  await refreshGallery(galleryId);
  return ok;
}

export async function movePhotos(ids: string[], toGalleryId: string): Promise<ActionResult> {
  await requireAdmin();
  const valid = photoIds(ids);
  if (!valid || !UUID_RE.test(toGalleryId)) return fail("Nothing selected.");
  const target = await galleryById(toGalleryId);
  if (!target) return fail("That gallery is gone. Reload the page.");
  const from = await galleriesOfPhotos(valid);
  for (const id of valid) await moveGalleryPhoto(id, toGalleryId);
  refresh([...from, target]);
  return ok;
}

export async function deletePhotos(ids: string[]): Promise<ActionResult> {
  await requireAdmin();
  const valid = photoIds(ids);
  if (!valid) return fail("Nothing selected.");
  const from = await galleriesOfPhotos(valid);
  const pathnames = await Promise.all(valid.map(deleteGalleryPhoto));
  await Promise.all(pathnames.filter((p): p is string => !!p).map(removeImage));
  refresh(from);
  return ok;
}

export async function makeCover(galleryId: string, photoId: string | null): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(galleryId) || (photoId !== null && !PHOTO_ID_RE.test(photoId))) return fail("Unknown photo.");
  if (!(await setSiteCover(galleryId, photoId))) return fail("That photo isn’t in this gallery.");
  await refreshGallery(galleryId);
  return ok;
}

/** A browser upload, staged in Blob by app/admin/upload: resize it and add it to the gallery. */
export async function finalizeGalleryUpload(galleryId: string, blob: { url: string; pathname: string }): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(galleryId)) return fail("Unknown gallery.");
  const gallery = await galleryById(galleryId);
  if (!gallery) {
    await removeImage(blob.pathname);
    return fail("That gallery is gone. Reload the page.");
  }
  const processed = await processStagedUpload(blob.url, blob.pathname);
  if (typeof processed === "string") return fail(processed);
  // Same layout as Lightroom's uploads: the gallery id and a random name, never the secret slug.
  const stored = await storeImage(`galleries/${gallery.id}`, randomToken(10), processed.file);
  try {
    await insertGalleryPhoto(gallery.id, {
      src: stored.url,
      pathname: stored.pathname,
      width: processed.info.width,
      height: processed.info.height,
      blurDataURL: processed.info.blurDataURL,
      // Like a Lightroom photo with no alt text; the dashboard lists these for a proper description.
      alt: "",
      caption: null,
      place: null,
      year: processed.capturedAt?.slice(0, 4) ?? null,
      capturedAt: processed.capturedAt,
    });
  } catch (err) {
    await removeImage(stored.pathname);
    throw err;
  }
  await refreshGallery(gallery.id);
  return ok;
}

// ── Galleries ───────────────────────────────────────────────────────────

/** "New gallery": just a name. Opens the new, empty gallery, ready for photos. */
export async function createGallery(formData: FormData) {
  await requireAdmin();
  const title = clean(formData.get("title"), 200);
  if (!title) return;
  const gallery = await upsertGallery({
    title,
    description: null,
    allowDownloads: false,
    showNames: false,
    password: null,
  });
  if (!gallery) return;
  revalidatePath("/admin", "layout");
  redirect(`/admin/galleries/${gallery.id}`);
}

export type GallerySettings = { title: string; description: string; allowDownloads: boolean; showNames: boolean };

export async function saveGallerySettings(galleryId: string, s: GallerySettings): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(galleryId)) return fail("Unknown gallery.");
  const title = clean(s.title, 200);
  if (!title) return fail("The gallery needs a title.");
  const saved = await saveGalleryOverrides(galleryId, {
    title,
    description: clean(s.description, 2000) || null,
    allowDownloads: !!s.allowDownloads,
    showNames: !!s.showNames,
  });
  if (!saved) return fail("That gallery is gone. Reload the page.");
  await refreshGallery(galleryId);
  return ok;
}

export async function revertGallerySetting(galleryId: string, field: GalleryField): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(galleryId) || !GALLERY_FIELDS.includes(field)) return fail("Unknown setting.");
  if (!(await revertGalleryOverride(galleryId, field))) return fail("That gallery is gone. Reload the page.");
  await refreshGallery(galleryId);
  return ok;
}

/** null removes the password. Either way every visitor has to come back in through the link. */
export async function setGalleryPassword(galleryId: string, password: string | null): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(galleryId)) return fail("Unknown gallery.");
  const value = password === null ? null : clean(password, 200);
  if (password !== null && (!value || value.length < 4)) return fail("Use at least 4 characters.");
  if (!(await setAdminPassword(galleryId, value))) return fail("That gallery is gone. Reload the page.");
  await refreshGallery(galleryId);
  return ok;
}

/** A new secret link; the old one stops working. */
export async function newGalleryLink(galleryId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(galleryId)) return fail("Unknown gallery.");
  const before = await galleryById(galleryId);
  const after = await rotateSlug(galleryId);
  if (!before || !after) return fail("That gallery is gone. Reload the page.");
  refresh([before, after]);
  return ok;
}

// ── Comments ────────────────────────────────────────────────────────────

export async function deleteGalleryComment(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const galleryId = String(formData.get("galleryId") ?? "");
  if (!UUID_RE.test(id) || !UUID_RE.test(galleryId)) return;
  await deleteComment(id);
  revalidatePath(`/admin/galleries/${galleryId}`);
}
