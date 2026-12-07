import { upsertGallery } from "@/lib/galleries/db";
import { GalleryBody, galleryResult, passwordChange } from "@/lib/galleries/lr";
import { jsonError, requireToken } from "@/lib/lr";
import { withLrLog } from "@/lib/lr-log";

/** Create a shared gallery (a Lightroom collection of type "Shared gallery"). */
async function post(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  const parsed = GalleryBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("bad_request", 400, parsed.error.issues.map((i) => `${i.path}: ${i.message}`).join("; "));
  const g = await upsertGallery({ ...parsed.data, password: passwordChange(parsed.data.password) ?? undefined });
  return Response.json(galleryResult(g!), { status: 201 });
}

// Every call is recorded for /admin/lightroom.
export const POST = withLrLog("gallery.create", post);
