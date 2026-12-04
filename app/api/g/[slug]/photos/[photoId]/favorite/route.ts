import { NextResponse } from "next/server";
import { favoriteCounts, recentFavoriteCount, recentFavoritesFromIp, toggleFavorite } from "@/lib/galleries/db";
import { visitorFor } from "@/lib/galleries/visitor";
import { requireGalleryPhoto } from "@/lib/galleries/photo-route";

type Ctx = RouteContext<"/api/g/[slug]/photos/[photoId]/favorite">;

/** Favorites per visitor, and per IP, in 10 minutes. */
const FAVORITE_LIMIT = 120;

async function setFavorite(request: Request, ctx: Ctx, on: boolean) {
  const { slug, photoId } = await ctx.params;
  const g = await requireGalleryPhoto(slug, photoId);
  if (g instanceof NextResponse) return g;
  // The first heart creates this browser's visitor (limited per IP).
  const v = await visitorFor(g, request);
  if (v instanceof NextResponse) return v;
  if (on) {
    const [byVisitor, byIp] = await Promise.all([recentFavoriteCount(v.visitorId), recentFavoritesFromIp(v.ipHash)]);
    if (byVisitor >= FAVORITE_LIMIT || byIp >= FAVORITE_LIMIT) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
  }
  await toggleFavorite(photoId, v.visitorId, on, v.ipHash);
  const counts = await favoriteCounts([photoId]);
  return NextResponse.json({ count: counts[photoId] ?? 0, mine: on });
}

export const PUT = (request: Request, ctx: Ctx) => setFavorite(request, ctx, true);
export const DELETE = (request: Request, ctx: Ctx) => setFavorite(request, ctx, false);
