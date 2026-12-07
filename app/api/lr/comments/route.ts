import { z } from "zod";
import { approvedForPhotos, createGalleryComment, createOwnerComment } from "@/lib/comments";
import { galleryPhoto } from "@/lib/galleries/db";
import { GALLERY_PHOTO_ID } from "@/lib/galleries/lr";
import { jsonError, requireToken } from "@/lib/lr";
import { findPhotoByIdLive } from "@/lib/photos-live";
import { SITE_NAME } from "@/lib/site";
import { withLrLog } from "@/lib/lr-log";

/** Portfolio frame ids ("adk-10") or shared-gallery photo ids ("gp…"). */
const ID_RE = new RegExp(`^(?:[a-z]+-\\d+|${GALLERY_PHOTO_ID.source.slice(1, -1)})$`);

/** GET /api/lr/comments?ids=ad-14,ad-15 → approved comments per frame, for Lightroom's Comments panel. */
export async function GET(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => ID_RE.test(s))
    .slice(0, 500);
  const byPhoto = await approvedForPhotos(ids);
  const comments = Object.fromEntries(
    Object.entries(byPhoto).map(([id, list]) => [
      id,
      list.map((c) => ({ ...c, createdAtUnix: Math.floor(new Date(c.createdAt).getTime() / 1000) })),
    ]),
  );
  return Response.json({ comments });
}

const Body = z.object({ photoId: z.string().regex(ID_RE), body: z.string().trim().min(1).max(2000) });

/** A comment typed in Lightroom: posted as the photographer, already approved. */
async function post(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("bad_request", 400, "Expected { photoId, body }.");
  const { photoId, body } = parsed.data;
  if (GALLERY_PHOTO_ID.test(photoId)) {
    if (!(await galleryPhoto(photoId, { includeHidden: true }))) return jsonError("not_found", 404, "That photo isn't on the site.");
    const c = await createGalleryComment({ photoId, visitorId: null, name: SITE_NAME, body, ipHash: null, source: "lightroom" });
    return Response.json({ ok: true, id: c.id }, { status: 201 });
  }
  if (!(await findPhotoByIdLive(photoId))) return jsonError("not_found", 404, "That frame isn't on the site.");
  const id = await createOwnerComment(photoId, SITE_NAME, body);
  return Response.json({ ok: true, id }, { status: 201 });
}

// Every call is recorded for /admin/lightroom.
export const POST = withLrLog("comment.post", post);
