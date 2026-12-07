import { downloadZip } from "client-zip";
import { NextResponse } from "next/server";
import { requireGallery } from "@/lib/galleries/access";
import { listGalleryPhotos, visitorFavoriteIds } from "@/lib/galleries/db";
import { downloadName, zipName } from "@/lib/galleries/tokens";

// Big galleries take a while to stream; use the platform's full function time.
export const maxDuration = 300;

/**
 * GET /api/g/[slug]/download?set=all|favorites — the gallery (or this
 * visitor's favorites) as one zip. Built while it downloads: each photo is
 * fetched from Blob and streamed straight into the archive (stored, not
 * re-compressed), so memory stays flat however large the gallery is.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/g/[slug]/download">) {
  const g = await requireGallery((await ctx.params).slug);
  if (g instanceof NextResponse) return g;
  const { gallery, visitorId } = g;
  if (!gallery.allowDownloads) return NextResponse.json({ error: "downloads_disabled" }, { status: 403 });

  const set = new URL(request.url).searchParams.get("set") ?? "all";
  if (set !== "all" && set !== "favorites") return NextResponse.json({ error: "bad_set" }, { status: 400 });

  let photos = await listGalleryPhotos(gallery.id);
  const total = photos.length;
  if (set === "favorites") {
    const mine = new Set(visitorId ? await visitorFavoriteIds(gallery.id, visitorId) : []);
    photos = photos.filter((p) => mine.has(p.id));
    if (photos.length === 0) return NextResponse.json({ error: "no_favorites" }, { status: 400 });
  }

  async function* files() {
    for (const p of photos) {
      const res = await fetch(p.src);
      if (!res.ok || !res.body) throw new Error(`Couldn't fetch photo ${p.id} (${res.status})`);
      yield { input: res, name: downloadName(gallery.title, p.position, total), lastModified: new Date() };
    }
  }

  const zip = downloadZip(files());
  return new Response(zip.body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${zipName(gallery.title, set === "favorites" ? "favorites" : undefined)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
