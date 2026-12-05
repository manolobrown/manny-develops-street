import type { Metadata } from "next";
import Link from "next/link";
import { adminGallerySummaries } from "@/lib/galleries/db";
import { galleryUrl } from "@/lib/galleries/lr";
import { CopyLink } from "./CopyLink";

export const metadata: Metadata = { title: "Galleries", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const label = "font-mono text-[11px] uppercase tracking-[0.08em]";

export default async function AdminGalleriesPage(props: PageProps<"/admin/galleries">) {
  const galleries = await adminGallerySummaries();
  const deleted = (await props.searchParams).deleted === "1";
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 md:px-6">
      <div className={`flex items-baseline justify-between ${label} opacity-70`}>
        <span>Admin</span>
        <Link href="/admin/comments" className="underline">
          Portfolio comments
        </Link>
      </div>
      <h1 className="mt-4 font-serif text-4xl">Shared galleries</h1>
      <p className={`mt-2 ${label} opacity-70`}>
        {galleries.length} {galleries.length === 1 ? "gallery" : "galleries"} · created and edited from Lightroom
      </p>

      {deleted && (
        <p role="status" className="mt-6 border border-current/30 px-3 py-2 text-sm">
          Gallery deleted. If its collection is still in Lightroom, delete it there too.
        </p>
      )}

      {galleries.length === 0 && (
        <p className="mt-10 opacity-70">No galleries yet. In Lightroom, make a published collection and choose “Shared gallery”.</p>
      )}

      <ul className="mt-10 space-y-8">
        {galleries.map((g) => (
          <li key={g.id} className="border-t border-current/20 pt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <Link href={`/admin/galleries/${g.id}`} className="text-xl font-medium underline-offset-4 hover:underline">
                {g.title}
              </Link>
              <span className={`${label} opacity-60`}>
                {[g.hasPassword && "Password", g.allowDownloads && "Downloads on", g.showNames && "Names shown"]
                  .filter(Boolean)
                  .join(" · ") || "Open link"}
              </span>
            </div>
            <div className="mt-3">
              <CopyLink url={galleryUrl(g.slug)} />
            </div>
            <p className={`mt-3 ${label} opacity-70`}>
              {g.photos} photos · {g.favorites} favorites · {g.visitors} visitors · {g.comments} comments
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
