import { NextResponse } from "next/server";
import { z } from "zod";
import { grantAccess } from "@/lib/galleries/access";
import { galleryBySlug } from "@/lib/galleries/db";
import { verifyPassword } from "@/lib/galleries/tokens";

const Body = z.object({ password: z.string().max(200) });

/** Check a gallery password and, if right, remember it in this browser for 30 days. */
export async function POST(request: Request, ctx: RouteContext<"/api/g/[slug]/unlock">) {
  const gallery = await galleryBySlug((await ctx.params).slug);
  if (!gallery) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!gallery.passwordHash) return NextResponse.json({ ok: true });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !verifyPassword(parsed.data.password, gallery.passwordHash)) {
    return NextResponse.json({ error: "wrong_password" }, { status: 401 });
  }
  await grantAccess(gallery);
  return NextResponse.json({ ok: true });
}
