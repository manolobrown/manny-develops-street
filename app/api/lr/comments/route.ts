import { z } from "zod";
import { approvedForPhotos, createOwnerComment } from "@/lib/comments";
import { jsonError, requireToken } from "@/lib/lr";
import { findPhotoByIdLive } from "@/lib/photos-live";
import { SITE_NAME } from "@/lib/site";

const ID_RE = /^[a-z]+-\d+$/;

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
export async function POST(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("bad_request", 400, "Expected { photoId, body }.");
  if (!(await findPhotoByIdLive(parsed.data.photoId))) return jsonError("not_found", 404, "That frame isn't on the site.");
  const id = await createOwnerComment(parsed.data.photoId, SITE_NAME, parsed.data.body);
  return Response.json({ ok: true, id }, { status: 201 });
}
