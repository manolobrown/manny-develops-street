import { NextResponse } from "next/server";
import { CONTACT_FROM, CONTACT_TO, escapeHtml, resend } from "@/lib/email";
import { requireGallery } from "@/lib/galleries/access";
import { listGalleryPhotos, recentPicksCount, recordPicks, visitorFavoriteIds, visitorName } from "@/lib/galleries/db";
import { photoUrl } from "@/lib/galleries/lr";

/** Sends per visitor per hour. */
const MAX_SENDS_PER_HOUR = 3;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "Send my picks to Manuel": emails Manny the visitor's favorites (name,
 * count, photo numbers and links) and records it for the admin page.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/g/[slug]/picks">) {
  const g = await requireGallery((await ctx.params).slug);
  if (g instanceof NextResponse) return g;
  const { gallery, visitorId } = g;
  if (!visitorId) return NextResponse.json({ error: "no_favorites", message: "Favorite some photos first." }, { status: 400 });

  const ids = await visitorFavoriteIds(gallery.id, visitorId);
  if (ids.length === 0) return NextResponse.json({ error: "no_favorites", message: "Favorite some photos first." }, { status: 400 });
  const name = await visitorName(visitorId);
  if (!name) return NextResponse.json({ error: "name_required", message: "Add your name first." }, { status: 400 });
  if ((await recentPicksCount(visitorId)) >= MAX_SENDS_PER_HOUR) {
    return NextResponse.json({ error: "rate_limited", message: "You've sent your picks a few times already. Try again later." }, { status: 429 });
  }

  const photos = await listGalleryPhotos(gallery.id);
  const picked = photos.filter((p) => ids.includes(p.id));
  const origin = new URL(request.url).origin;
  const subject = `[Site] ${name} sent ${picked.length} picks from "${gallery.title}"`;
  const list = picked
    .map((p) => `<li><a href="${photoUrl(gallery.slug, p.id).replace(/^https?:\/\/[^/]+/, origin)}">Photo ${pad(p.position)}</a></li>`)
    .join("");
  const html = `
    <h2>${escapeHtml(name)} picked ${picked.length} ${picked.length === 1 ? "photo" : "photos"} in "${escapeHtml(gallery.title)}"</h2>
    <p>Numbers: ${picked.map((p) => pad(p.position)).join(", ")}</p>
    <ul>${list}</ul>
    <p><a href="${origin}/admin/galleries/${gallery.id}">Open the gallery in admin</a></p>
  `;

  if (!resend) {
    console.log("[gallery-picks] (no resend key — logging only)", { subject });
  } else {
    try {
      await resend.emails.send({ from: CONTACT_FROM, to: CONTACT_TO, subject, html });
    } catch (err) {
      console.error("[gallery-picks] email failed", err);
      return NextResponse.json({ error: "send_failed", message: "Couldn't send. Please try again." }, { status: 502 });
    }
  }
  await recordPicks(gallery.id, visitorId, ids);
  return NextResponse.json({ ok: true, count: picked.length });
}
