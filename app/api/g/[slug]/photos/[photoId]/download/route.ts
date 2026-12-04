import { NextResponse } from "next/server";
import { requireGalleryPhoto } from "@/lib/galleries/photo-route";
import { downloadName } from "@/lib/galleries/tokens";

/** The photo as a file download, only when the gallery allows downloads. */
export async function GET(_request: Request, ctx: RouteContext<"/api/g/[slug]/photos/[photoId]/download">) {
  const { slug, photoId } = await ctx.params;
  const g = await requireGalleryPhoto(slug, photoId);
  if (g instanceof NextResponse) return g;
  if (!g.gallery.allowDownloads) return NextResponse.json({ error: "downloads_disabled" }, { status: 403 });

  const upstream = await fetch(g.photo.src);
  if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "unavailable" }, { status: 502 });
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": `attachment; filename="${downloadName(g.gallery.title, g.photo.position)}"`,
      "Cache-Control": "private, no-store",
      ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length")! } : {}),
    },
  });
}
