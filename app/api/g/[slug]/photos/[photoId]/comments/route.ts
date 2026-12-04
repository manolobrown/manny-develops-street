import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clientIp,
  createGalleryComment,
  galleryComments,
  hashIp,
  RATE_LIMIT,
  recentCountForIp,
  recentCountForVisitor,
} from "@/lib/comments";
import { CONTACT_FROM, CONTACT_TO, escapeHtml, resend } from "@/lib/email";
import { rememberVisitor } from "@/lib/galleries/access";
import { ensureVisitor, visitorName } from "@/lib/galleries/db";
import { requireGalleryPhoto } from "@/lib/galleries/photo-route";

type Ctx = RouteContext<"/api/g/[slug]/photos/[photoId]/comments">;

export async function GET(_request: Request, ctx: Ctx) {
  const { slug, photoId } = await ctx.params;
  const g = await requireGalleryPhoto(slug, photoId);
  if (g instanceof NextResponse) return g;
  return NextResponse.json({ comments: await galleryComments(photoId) }, { headers: { "Cache-Control": "private, no-store" } });
}

const Body = z.object({
  body: z.string().trim().min(1, "Write a comment first").max(2000, "Keep it under 2000 characters"),
  /** Honeypot. */
  website: z.string().optional(),
});

/** A visitor's comment: shown straight away to everyone with the link, and emailed to Manny. */
export async function POST(request: Request, ctx: Ctx) {
  const { slug, photoId } = await ctx.params;
  const g = await requireGalleryPhoto(slug, photoId);
  if (g instanceof NextResponse) return g;

  const { isBot } = await checkBotId();
  if (isBot) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "validation_failed", issues: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  if (parsed.data.website) return NextResponse.json({ ok: true }, { status: 201 });

  const visitorId = await ensureVisitor(g.gallery.id, g.visitorId);
  if (visitorId !== g.visitorId) await rememberVisitor(g.gallery.id, visitorId);
  const ipHash = hashIp(clientIp(request));
  const [byVisitor, byIp] = await Promise.all([recentCountForVisitor(visitorId), recentCountForIp(ipHash)]);
  if (byVisitor >= RATE_LIMIT || byIp >= RATE_LIMIT) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "600" } });
  }

  const name = (await visitorName(visitorId)) || "Someone";
  const comment = await createGalleryComment({ photoId, visitorId, name, body: parsed.data.body, ipHash });

  const origin = new URL(request.url).origin;
  const subject = `[Site] Comment in "${g.gallery.title}" from ${name}`;
  const html = `
    <h2>New comment in <a href="${origin}/g/${g.gallery.slug}/${photoId}">${escapeHtml(g.gallery.title)}</a>, photo ${g.photo.position}</h2>
    <p><strong>From:</strong> ${escapeHtml(name)}</p>
    <blockquote style="white-space: pre-wrap; border-left: 3px solid #ccc; margin: 0; padding-left: 12px">${escapeHtml(parsed.data.body)}</blockquote>
    <p style="margin-top: 24px"><a href="${origin}/admin/galleries/${g.gallery.id}">Open the gallery in admin</a></p>
  `;
  if (!resend) {
    console.log("[gallery-comments] (no resend key — logging only)", { subject });
  } else {
    try {
      await resend.emails.send({ from: CONTACT_FROM, to: CONTACT_TO, subject, html });
    } catch (err) {
      console.error("[gallery-comments] notification email failed", err);
    }
  }
  return NextResponse.json({ ok: true, comment }, { status: 201 });
}
