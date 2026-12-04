import { NextResponse } from "next/server";
import { checkBotId } from "botid/server";
import { z } from "zod";
import { approvedComments, clientIp, createComment, hashIp, RATE_LIMIT, recentCountForIp, signModeration } from "@/lib/comments";
import { resend, CONTACT_TO, CONTACT_FROM, escapeHtml } from "@/lib/email";
import { getAllPhotos, photoHref } from "@/lib/photos";

const findById = (id: string) => getAllPhotos().find((p) => p.id === id);

/** Approved comments for one frame. Cached briefly at the CDN; approvals show within ~30s. */
export async function GET(_request: Request, ctx: RouteContext<"/api/photos/[id]/comments">) {
  const { id } = await ctx.params;
  if (!findById(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const comments = await approvedComments(id);
  return NextResponse.json(
    { comments },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300" } },
  );
}

const CommentSchema = z.object({
  name: z.string().trim().min(1, "Please add your name").max(60),
  email: z.string().trim().email("That email doesn't look right").max(320).optional().or(z.literal("")),
  body: z.string().trim().min(2, "Comment is too short").max(2000, "Keep it under 2000 characters"),
  /** Honeypot: hidden from people, filled in by naive bots. */
  website: z.string().optional(),
});

export async function POST(request: Request, ctx: RouteContext<"/api/photos/[id]/comments">) {
  const { id } = await ctx.params;
  const photo = findById(id);
  if (!photo) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { isBot } = await checkBotId();
  if (isBot) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = CommentSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation_failed", issues: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const data = parsed.data;

  // Pretend success so the bot learns nothing.
  if (data.website) return NextResponse.json({ ok: true, status: "pending" }, { status: 201 });

  const ipHash = hashIp(clientIp(request));
  if ((await recentCountForIp(ipHash)) >= RATE_LIMIT) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "600" } });
  }

  const commentId = await createComment({
    photoId: id,
    name: data.name,
    email: data.email || null,
    body: data.body,
    ipHash,
  });

  // Moderation links point at whichever deployment received the comment.
  const origin = new URL(request.url).origin;
  const link = (action: "approve" | "reject") =>
    `${origin}/api/comments/moderate?id=${commentId}&action=${action}&sig=${signModeration(commentId, action)}`;
  const subject = `[Site] New comment on ${photo.label} from ${data.name}`;
  const html = `
    <h2>New comment on <a href="${origin}${photoHref(photo)}">${escapeHtml(photo.label)} · ${escapeHtml(photo.seriesTitle)}</a></h2>
    <p><strong>From:</strong> ${escapeHtml(data.name)}${data.email ? ` &lt;${escapeHtml(data.email)}&gt;` : ""}</p>
    <blockquote style="white-space: pre-wrap; border-left: 3px solid #ccc; margin: 0; padding-left: 12px">${escapeHtml(data.body)}</blockquote>
    <p style="margin-top: 24px">
      <a href="${link("approve")}">Approve</a> &nbsp;·&nbsp; <a href="${link("reject")}">Reject</a>
      &nbsp;·&nbsp; <a href="${origin}/admin/comments">All comments</a>
    </p>
  `;

  if (!resend) {
    console.log("[comments] (no resend key — logging only)", { subject, approve: link("approve"), reject: link("reject") });
  } else {
    try {
      await resend.emails.send({ from: CONTACT_FROM, to: CONTACT_TO, replyTo: data.email || undefined, subject, html });
    } catch (err) {
      // The comment is saved; it can still be approved from /admin/comments.
      console.error("[comments] notification email failed", err);
    }
  }

  return NextResponse.json({ ok: true, status: "pending" }, { status: 201 });
}
