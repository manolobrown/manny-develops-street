import { NextResponse } from "next/server";
import { rememberVisitor } from "@/lib/galleries/access";
import { ensureVisitor, favoriteCounts, recentFavoriteCount, toggleFavorite } from "@/lib/galleries/db";
import { requireGalleryPhoto } from "@/lib/galleries/photo-route";

type Ctx = RouteContext<"/api/g/[slug]/photos/[photoId]/favorite">;

/** Favorites per visitor in 10 minutes. */
const FAVORITE_LIMIT = 120;

async function setFavorite(ctx: Ctx, on: boolean) {
  const { slug, photoId } = await ctx.params;
  const g = await requireGalleryPhoto(slug, photoId);
  if (g instanceof NextResponse) return g;
  // The first heart creates this browser's visitor.
  const visitorId = await ensureVisitor(g.gallery.id, g.visitorId);
  if (visitorId !== g.visitorId) await rememberVisitor(g.gallery.id, visitorId);
  if (on && (await recentFavoriteCount(visitorId)) >= FAVORITE_LIMIT) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  await toggleFavorite(photoId, visitorId, on);
  const counts = await favoriteCounts([photoId]);
  return NextResponse.json({ count: counts[photoId] ?? 0, mine: on });
}

export const PUT = (_request: Request, ctx: Ctx) => setFavorite(ctx, true);
export const DELETE = (_request: Request, ctx: Ctx) => setFavorite(ctx, false);
