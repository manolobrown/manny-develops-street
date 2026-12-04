import { NextResponse } from "next/server";
import { z } from "zod";
import { rememberVisitor, requireGallery } from "@/lib/galleries/access";
import { ensureVisitor, setVisitorName } from "@/lib/galleries/db";

const Body = z.object({ name: z.string().trim().max(60).nullable() });

/** Set (or clear) the name this browser's favorites and comments show under. */
export async function POST(request: Request, ctx: RouteContext<"/api/g/[slug]/visitor">) {
  const g = await requireGallery((await ctx.params).slug);
  if (g instanceof NextResponse) return g;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const visitorId = await ensureVisitor(g.gallery.id, g.visitorId);
  if (visitorId !== g.visitorId) await rememberVisitor(g.gallery.id, visitorId);
  const name = parsed.data.name || null;
  await setVisitorName(visitorId, name);
  return NextResponse.json({ name });
}
