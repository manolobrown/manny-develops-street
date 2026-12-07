"use server";

import { requireAdmin } from "@/lib/admin/auth";
import { revalidatePath, updateTag } from "next/cache";
import { processStagedUpload } from "@/lib/admin/upload";
import { removeImage, storeImage } from "@/lib/lr";
import { getSiteContentFresh, saveSiteContent, SITE_CONTENT_TAG } from "@/lib/site-content";
import { DEFAULT_CONTENT, EMAIL_RE, INSTAGRAM_RE, mergeContent, type SiteContent } from "@/lib/site-content-defaults";
import type { ActionResult } from "../galleries/actions";

/*
 * Server actions for /admin/site. Each one checks the admin session (requireAdmin).
 * After a save every page is regenerated on its next visit, so the change is
 * live right away.
 */

const ok: ActionResult = { ok: true };
const fail = (error: string): ActionResult => ({ ok: false, error });

function refresh() {
  updateTag(SITE_CONTENT_TAG);
  revalidatePath("/", "layout");
}

/** A headshot this site stored in Blob (site/…), which we may delete when it's replaced. */
const ownBlob = (src: string) => {
  const m = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/(site\/[^?#]+)$/.exec(src);
  return m ? m[1] : null;
};

export async function saveSite(input: SiteContent): Promise<ActionResult> {
  await requireAdmin();
  // mergeContent keeps only known fields of the right type, trims and caps them,
  // and turns blanks back into defaults.
  const next = mergeContent(input);
  const { content: current } = await getSiteContentFresh();
  // The headshot only changes through its own upload and reset actions.
  next.about.headshot = current.about.headshot;

  for (const [field, value] of [
    ["Email", next.contact.email],
    ["Editorial email", next.contact.editorialEmail],
  ] as const) {
    if (!EMAIL_RE.test(value)) return fail(`${field} doesn’t look like an email address.`);
  }
  if (!INSTAGRAM_RE.test(next.contact.instagram)) return fail("Instagram must be a link like https://instagram.com/yourname.");

  await saveSiteContent(next);
  refresh();
  return ok;
}

/** A new headshot from the upload widget (staged in Blob by app/admin/upload). */
export async function finalizeHeadshotUpload(blob: { url: string; pathname: string }): Promise<ActionResult> {
  await requireAdmin();
  const processed = await processStagedUpload(blob.url, blob.pathname);
  if (typeof processed === "string") return fail(processed);
  const stored = await storeImage("site", "headshot", processed.file);
  const { content } = await getSiteContentFresh();
  const previous = ownBlob(content.about.headshot.src);
  content.about.headshot = {
    src: stored.url,
    width: processed.info.width,
    height: processed.info.height,
    blurDataURL: processed.info.blurDataURL,
  };
  await saveSiteContent(content);
  if (previous) await removeImage(previous);
  refresh();
  return ok;
}

export async function resetHeadshot(): Promise<ActionResult> {
  await requireAdmin();
  const { content } = await getSiteContentFresh();
  const previous = ownBlob(content.about.headshot.src);
  content.about.headshot = DEFAULT_CONTENT.about.headshot;
  await saveSiteContent(content);
  if (previous) await removeImage(previous);
  refresh();
  return ok;
}
