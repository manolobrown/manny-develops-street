import { requireAdminApi } from "@/lib/admin/auth";
import { revalidatePath } from "next/cache";
import { deleteGallery, galleryById } from "@/lib/galleries/db";
import { removeImage } from "@/lib/lr";

/** Forgiving comparison for the typed confirmation: case, spacing and curly quotes don't matter. */
const normalize = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

/**
 * POST from the admin gallery page's "Delete gallery" form. The form must
 * carry the gallery's title, typed by hand (field confirm), so a stray click
 * can't delete anything. Deletes the gallery with its photos (and their Blob
 * files), visitors, favorites and comments, then redirects to the list.
 * Signed-in admins only (requireAdminApi).
 */
export async function POST(request: Request, ctx: RouteContext<"/admin/galleries/[id]/delete">) {
  const denied = await requireAdminApi(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const gallery = await galleryById(id);
  if (!gallery) return new Response(null, { status: 303, headers: { Location: "/admin/galleries" } });

  const form = await request.formData();
  if (normalize(String(form.get("confirm") ?? "")) !== normalize(gallery.title)) {
    return new Response(null, { status: 303, headers: { Location: `/admin/galleries/${id}?delete=mismatch#delete` } });
  }

  const result = await deleteGallery(id);
  if (result) await Promise.all(result.pathnames.map(removeImage));
  revalidatePath("/admin/galleries");
  revalidatePath(`/g/${gallery.slug}`, "layout");
  return new Response(null, { status: 303, headers: { Location: "/admin/galleries?deleted=1" } });
}
