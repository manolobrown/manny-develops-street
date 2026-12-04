import { NextResponse } from "next/server";
import { requireGallery } from "@/lib/galleries/access";
import { favoriteSummary, listGalleryPhotos, visitorName } from "@/lib/galleries/db";

/** Favorites (counts, this visitor's hearts, and names if the gallery shows them) and the visitor's name. */
export async function GET(_request: Request, ctx: RouteContext<"/api/g/[slug]/state">) {
  const g = await requireGallery((await ctx.params).slug);
  if (g instanceof NextResponse) return g;
  const { gallery, visitorId } = g;
  const [photos, favorites, name] = await Promise.all([
    listGalleryPhotos(gallery.id),
    favoriteSummary(gallery.id, visitorId, gallery.showNames),
    visitorName(visitorId),
  ]);
  return NextResponse.json(
    {
      gallery: {
        title: gallery.title,
        description: gallery.description,
        allowDownloads: gallery.allowDownloads,
        showNames: gallery.showNames,
        photoCount: photos.length,
      },
      visitor: visitorId ? { name } : null,
      favorites,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
