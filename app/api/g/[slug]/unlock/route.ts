import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, hashIp } from "@/lib/comments";
import { grantAccess } from "@/lib/galleries/access";
import { galleryBySlug, recentUnlockFailures, recordUnlockFailure } from "@/lib/galleries/db";
import { verifyPasswordAsync } from "@/lib/galleries/tokens";

const Body = z.object({ password: z.string().max(200) });

/** Wrong passwords allowed per gallery per IP in 10 minutes. */
const MAX_FAILURES = 10;

/** Check a gallery password and, if right, remember it in this browser for 30 days. */
export async function POST(request: Request, ctx: RouteContext<"/api/g/[slug]/unlock">) {
  const gallery = await galleryBySlug((await ctx.params).slug);
  if (!gallery) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!gallery.passwordHash) return NextResponse.json({ ok: true });

  const ipHash = hashIp(clientIp(request));
  if ((await recentUnlockFailures(gallery.id, ipHash)) >= MAX_FAILURES) {
    return NextResponse.json({ error: "too_many_attempts" }, { status: 429, headers: { "Retry-After": "600" } });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !(await verifyPasswordAsync(parsed.data.password, gallery.passwordHash))) {
    await recordUnlockFailure(gallery.id, ipHash);
    return NextResponse.json({ error: "wrong_password" }, { status: 401 });
  }
  await grantAccess(gallery);
  return NextResponse.json({ ok: true });
}
