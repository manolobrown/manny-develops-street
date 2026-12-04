import "server-only";
import { NextResponse } from "next/server";
import { clientIp, hashIp } from "@/lib/comments";
import { rememberVisitor, type GalleryContext } from "./access.ts";
import { ensureVisitor, recentVisitorsFromIp } from "./db.ts";

/** New visitors one IP may create in 10 minutes, across galleries (cookieless floods). */
export const NEW_VISITORS_PER_IP = 20;

/**
 * This browser's visitor id in the gallery, creating (and remembering) one if
 * needed — unless this IP has created too many recently. Also returns the IP hash.
 */
export async function visitorFor(
  g: GalleryContext,
  request: Request,
): Promise<{ visitorId: string; ipHash: string } | NextResponse> {
  const ipHash = hashIp(clientIp(request));
  if (g.visitorId) {
    const visitorId = await ensureVisitor(g.gallery.id, g.visitorId, ipHash);
    if (visitorId === g.visitorId) return { visitorId, ipHash };
    // The cookie pointed at a deleted visitor: a new one was created; fall through to remember it.
    await rememberVisitor(g.gallery.id, visitorId);
    return { visitorId, ipHash };
  }
  if ((await recentVisitorsFromIp(ipHash)) >= NEW_VISITORS_PER_IP) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "600" } });
  }
  const visitorId = await ensureVisitor(g.gallery.id, null, ipHash);
  await rememberVisitor(g.gallery.id, visitorId);
  return { visitorId, ipHash };
}
