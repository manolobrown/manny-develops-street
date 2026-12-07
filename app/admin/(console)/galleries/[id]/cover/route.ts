import { requireAdminApi } from "@/lib/admin/auth";
import { revalidatePath } from "next/cache";
import { setSiteCover } from "@/lib/galleries/db";

/**
 * POST from the admin gallery page's "Make cover" / "Use first photo" buttons
 * (form field photoId; empty = use the first photo). Signed-in admins only
 * (requireAdminApi). Redirects back to the gallery page.
 */
export async function POST(request: Request, ctx: RouteContext<"/admin/galleries/[id]/cover">) {
  const denied = await requireAdminApi(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const form = await request.formData();
  const photoId = String(form.get("photoId") ?? "").trim() || null;
  if (photoId !== null && !/^gp[A-Za-z0-9]{14}$/.test(photoId)) return new Response("Bad photo", { status: 400 });
  const ok = await setSiteCover(id, photoId);
  if (!ok) return new Response("That photo isn't in this gallery.", { status: 400 });
  revalidatePath(`/admin/galleries/${id}`);
  return new Response(null, { status: 303, headers: { Location: `/admin/galleries/${id}` } });
}
