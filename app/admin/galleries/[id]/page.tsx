import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminGalleryDetail } from "@/lib/galleries/db";
import { galleryUrl } from "@/lib/galleries/lr";
import { deleteGalleryComment } from "../actions";
import { CopyLink } from "../CopyLink";

export const metadata: Metadata = { title: "Gallery", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const label = "font-mono text-[11px] uppercase tracking-[0.08em]";
const pad = (n: number) => String(n).padStart(2, "0");
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

/** "Ana, Mom, Someone ×2" */
function namesLine(names: string[]): string {
  const anon = names.filter((n) => n === "Someone").length;
  const named = names.filter((n) => n !== "Someone");
  return [...named, anon ? `Someone${anon > 1 ? ` ×${anon}` : ""}` : null].filter(Boolean).join(", ");
}

export default async function AdminGalleryPage(props: PageProps<"/admin/galleries/[id]">) {
  const detail = await adminGalleryDetail((await props.params).id);
  if (!detail) notFound();
  const mismatch = (await props.searchParams).delete === "mismatch";
  const { gallery, photos, favorites, visitors, comments } = detail;
  const cover = photos.find((p) => p.id === gallery.coverPhotoId);
  const byFavorites = [...photos].sort((a, b) => (favorites[b.id]?.count ?? 0) - (favorites[a.id]?.count ?? 0) || a.position - b.position);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 md:px-6">
      <Link href="/admin/galleries" className={`${label} underline opacity-70`}>
        ← All galleries
      </Link>
      <h1 className="mt-4 font-serif text-4xl">{gallery.title}</h1>
      <div className="mt-4">
        <CopyLink url={galleryUrl(gallery.slug)} />
      </div>
      <p className={`mt-3 ${label} opacity-70`}>
        {photos.length} photos · {visitors.length} visitors · {comments.length} comments
        {gallery.hasPassword ? " · Password" : ""}
        {gallery.allowDownloads ? " · Downloads on" : ""}
        {gallery.showNames ? " · Names shown to visitors" : " · Names hidden from visitors"}
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border border-current/20 p-4">
        <span className={label}>Link preview cover</span>
        <span className="text-sm">
          {cover
            ? `Photo ${pad(cover.position)}, ${gallery.coverSource === "site" ? "chosen here" : "from the “cover” keyword in Lightroom"}`
            : "First photo (no cover chosen)"}
        </span>
        {cover && (
          <form method="post" action={`/admin/galleries/${gallery.id}/cover`} className="ml-auto">
            <input type="hidden" name="photoId" value="" />
            <button className={`${label} border border-current px-2 py-1 hover:opacity-70`}>Use first photo</button>
          </form>
        )}
        {gallery.hasPassword && (
          <p className="m-0 w-full text-xs opacity-60">This gallery has a password, so shared links show no photo.</p>
        )}
      </div>

      <h2 className={`mt-12 ${label}`}>Photos, most favorited first</h2>
      <ul className="mt-4 space-y-6">
        {byFavorites.map((p) => {
          const fav = favorites[p.id] ?? { count: 0, mine: false, names: [] };
          const photoComments = comments.filter((c) => c.photoId === p.id);
          return (
            <li key={p.id} className="grid grid-cols-[96px_1fr] gap-4 border-t border-current/20 pt-4">
              <Link href={`/g/${gallery.slug}/${p.id}`}>
                <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="96px" className="h-auto w-24" />
              </Link>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={`m-0 ${label}`}>
                    {pad(p.position)} · <span aria-hidden>♥</span> {fav.count}
                  </p>
                  {p.id === gallery.coverPhotoId ? (
                    <span className={`${label} bg-accent px-2 py-1 text-white`}>Cover</span>
                  ) : (
                    <form method="post" action={`/admin/galleries/${gallery.id}/cover`}>
                      <input type="hidden" name="photoId" value={p.id} />
                      <button className={`${label} border border-current px-2 py-1 opacity-70 hover:opacity-100`}>Make cover</button>
                    </form>
                  )}
                </div>
                {fav.count > 0 && <p className="mt-1 text-sm">{namesLine(fav.names ?? [])}</p>}
                {photoComments.map((c) => (
                  <div key={c.id} className="mt-3 flex items-start justify-between gap-4 text-sm">
                    <p className="m-0">
                      <span className="font-medium">{c.name}</span>
                      <span className={`ml-2 ${label} opacity-60`}>
                        {when(c.createdAt)}
                        {c.source === "lightroom" ? " · from Lightroom" : ""}
                      </span>
                      <span className="mt-1 block whitespace-pre-wrap">{c.body}</span>
                    </p>
                    <form action={deleteGalleryComment}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="galleryId" value={gallery.id} />
                      <button className={`${label} border border-current px-2 py-1 opacity-60 hover:opacity-100`}>Delete</button>
                    </form>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <h2 className={`mt-12 ${label}`}>Visitors</h2>
      {visitors.length === 0 ? (
        <p className="mt-4 opacity-70">Nobody has favorited or commented yet.</p>
      ) : (
        <table className="mt-4 w-full text-left text-sm">
          <thead className={`${label} opacity-60`}>
            <tr>
              <th className="py-2 font-normal">Name</th>
              <th className="py-2 font-normal">Favorites</th>
              <th className="py-2 font-normal">Comments</th>
              <th className="py-2 font-normal">Picks</th>
              <th className="py-2 font-normal">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {visitors.map((v) => (
              <tr key={v.id} className="border-t border-current/20">
                <td className="py-2">{v.name ?? <span className="opacity-60">Someone</span>}</td>
                <td className="py-2 tabular-nums">{v.favorites}</td>
                <td className="py-2 tabular-nums">{v.comments}</td>
                <td className="py-2">
                  {v.picksSentAt ? `Picks sent ${when(v.picksSentAt)} (${v.picksCount})` : <span className="opacity-60">—</span>}
                </td>
                <td className="py-2">{when(v.lastSeenAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <section id="delete" className="mt-16 border border-accent/60 p-4">
        <h2 className={`m-0 ${label} text-accent`}>Delete this gallery</h2>
        <p className="mt-3 mb-0 text-sm">
          Removes the gallery from the site for good: its link stops working, and its {photos.length} photos,{" "}
          {visitors.length} visitors, favorites and {comments.length} comments are deleted. This can&apos;t be undone. The photos
          stay in your Lightroom catalog.
        </p>
        <p className="mt-2 mb-0 text-sm opacity-70">
          Also delete the collection in Lightroom, or the next Publish there creates this gallery again with a new link.
        </p>
        {mismatch && (
          <p role="alert" className="mt-3 mb-0 text-sm text-accent">
            The title you typed didn&apos;t match, so nothing was deleted.
          </p>
        )}
        <details className="mt-4" open={mismatch}>
          <summary className={`${label} cursor-pointer border border-accent px-2 py-1 text-accent [list-style:none] inline-block`}>
            Delete gallery…
          </summary>
          <form method="post" action={`/admin/galleries/${gallery.id}/delete`} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="flex min-w-[16rem] flex-1 flex-col gap-1 text-sm">
              <span>
                Type <strong>{gallery.title}</strong> to confirm
              </span>
              <input
                name="confirm"
                required
                autoComplete="off"
                className="border border-current/40 bg-transparent px-2 py-1.5"
              />
            </label>
            <button className={`${label} bg-accent px-3 py-2 text-white hover:opacity-85`}>Delete forever</button>
          </form>
        </details>
      </section>
    </main>
  );
}
