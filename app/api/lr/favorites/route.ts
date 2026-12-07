import { favoriteCounts } from "@/lib/galleries/db";
import { GALLERY_PHOTO_ID } from "@/lib/galleries/lr";
import { requireToken } from "@/lib/lr";

/** GET /api/lr/favorites?ids=gp…,gp… → { counts: { [id]: n } }, for Lightroom's ratings. */
export async function GET(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => GALLERY_PHOTO_ID.test(s))
    .slice(0, 500);
  return Response.json({ counts: await favoriteCounts(ids) });
}
