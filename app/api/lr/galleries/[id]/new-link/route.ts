import { rotateSlug } from "@/lib/galleries/db";
import { galleryResult } from "@/lib/galleries/lr";
import { jsonError, requireToken } from "@/lib/lr";

/** Replace the gallery's link. The old one stops working; favorites and comments are kept. */
export async function POST(request: Request, ctx: RouteContext<"/api/lr/galleries/[id]/new-link">) {
  const denied = requireToken(request);
  if (denied) return denied;
  const g = await rotateSlug((await ctx.params).id);
  return g ? Response.json(galleryResult(g)) : jsonError("not_found", 404, "That gallery isn't on the site.");
}
