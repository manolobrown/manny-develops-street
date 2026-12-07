import { deleteGallery, galleryById, upsertGallery } from "@/lib/galleries/db";
import { GalleryBody, galleryResult, passwordChange } from "@/lib/galleries/lr";
import { jsonError, removeImage, requireToken } from "@/lib/lr";
import { withLrLog } from "@/lib/lr-log";

type Ctx = RouteContext<"/api/lr/galleries/[id]">;

export async function GET(request: Request, ctx: Ctx) {
  const denied = requireToken(request);
  if (denied) return denied;
  const g = await galleryById((await ctx.params).id);
  return g ? Response.json(galleryResult(g)) : jsonError("not_found", 404, "That gallery isn't on the site.");
}

/** Update title, description, downloads, names and password. A password change ends existing access. */
async function put(request: Request, ctx: Ctx) {
  const denied = requireToken(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  const parsed = GalleryBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("bad_request", 400, parsed.error.issues.map((i) => `${i.path}: ${i.message}`).join("; "));
  const g = await upsertGallery({ id, ...parsed.data, password: passwordChange(parsed.data.password) });
  return g ? Response.json(galleryResult(g)) : jsonError("not_found", 404, "That gallery isn't on the site.");
}

/** Delete the gallery with its photos, favorites, visitors and comments. */
async function remove(request: Request, ctx: Ctx) {
  const denied = requireToken(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  const result = await deleteGallery(id);
  if (!result) return Response.json({ ok: true, id, existed: false });
  await Promise.all(result.pathnames.map(removeImage));
  return Response.json({ ok: true, id, existed: true });
}

// Every call is recorded for /admin/lightroom.
export const PUT = withLrLog("gallery.update", put);
export const DELETE = withLrLog("gallery.delete", remove);
