"use server";

import { requireAdmin } from "@/lib/admin/auth";
import { revalidatePath } from "next/cache";
import { findSeries } from "@/content/series";
import { PHOTO_FIELDS, type PhotoField } from "@/lib/admin/overrides";
import {
  deletePortfolioPhotos,
  FRAME_ID_RE,
  insertPortfolioFrame,
  revertPortfolioOverride,
  savePortfolioOverrides,
  setPortfolioHidden,
} from "@/lib/admin/portfolio";
import { processStagedUpload } from "@/lib/admin/upload";
import { refreshPages, removeImage } from "@/lib/lr";
import type { ActionResult } from "../galleries/actions";

/*
 * Server actions for /admin/portfolio. Only frames published from Lightroom
 * (or uploaded here) can change; repo frames live in content/series.ts.
 * Each one checks the admin session first (requireAdmin).
 */

const ok: ActionResult = { ok: true };
const fail = (error: string): ActionResult => ({ ok: false, error });

function frameIds(ids: unknown): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000) return null;
  return ids.every((id) => typeof id === "string" && FRAME_ID_RE.test(id)) ? (ids as string[]) : null;
}

/** Every public page that lists frames, plus the admin. */
function refresh() {
  refreshPages();
  revalidatePath("/admin", "layout");
}

export async function savePortfolioPhoto(id: string, changes: Partial<Record<PhotoField, string | null>>): Promise<ActionResult> {
  await requireAdmin();
  if (!FRAME_ID_RE.test(id)) return fail("That frame can’t be edited here.");
  const limits: Record<PhotoField, number> = { alt: 500, caption: 1000, place: 200, year: 4 };
  const tidy: Partial<Record<PhotoField, string | null>> = {};
  for (const field of PHOTO_FIELDS) {
    if (!(field in changes)) continue;
    const v = changes[field];
    tidy[field] = (typeof v === "string" ? v.trim().slice(0, limits[field]) : "") || null;
  }
  if (tidy.year && !/^\d{4}$/.test(tidy.year)) return fail("Year must be four digits, like 2024.");
  if ("alt" in tidy && !tidy.alt) return fail("Alt text can’t be empty: it’s what screen readers say instead of the photo.");
  if (!(await savePortfolioOverrides(id, tidy))) return fail("That frame is gone. Reload the page.");
  refresh();
  return ok;
}

export async function revertPortfolioField(id: string, field: PhotoField): Promise<ActionResult> {
  await requireAdmin();
  if (!FRAME_ID_RE.test(id) || !PHOTO_FIELDS.includes(field)) return fail("Unknown frame.");
  if (!(await revertPortfolioOverride(id, field))) return fail("That frame is gone. Reload the page.");
  refresh();
  return ok;
}

export async function setPortfolioPhotosHidden(ids: string[], hidden: boolean): Promise<ActionResult> {
  await requireAdmin();
  const valid = frameIds(ids);
  if (!valid) return fail("Only frames from Lightroom can be hidden here.");
  await setPortfolioHidden(valid, !!hidden);
  refresh();
  return ok;
}

export async function deletePortfolioFrames(ids: string[]): Promise<ActionResult> {
  await requireAdmin();
  const valid = frameIds(ids);
  if (!valid) return fail("Only frames from Lightroom can be deleted here.");
  const pathnames = await deletePortfolioPhotos(valid);
  await Promise.all(pathnames.map(removeImage));
  refresh();
  return ok;
}

export async function finalizePortfolioUpload(slug: string, blob: { url: string; pathname: string }): Promise<ActionResult> {
  await requireAdmin();
  if (!findSeries(slug)) {
    await removeImage(blob.pathname);
    return fail("Unknown series.");
  }
  const processed = await processStagedUpload(blob.url, blob.pathname);
  if (typeof processed === "string") return fail(processed);
  await insertPortfolioFrame(slug, processed.file, processed.info, processed.capturedAt?.slice(0, 4) ?? null);
  refresh();
  return ok;
}
