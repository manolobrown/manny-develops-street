import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPage, Section } from "@/components/admin/AdminPage";
import { Badge, EmptyState, Notice } from "@/components/admin/bits";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { Tabs } from "@/components/admin/Tabs";
import { btn, input, label, plural, when } from "@/components/admin/ui";
import { adminGalleryDetail, galleryById } from "@/lib/galleries/db";
import { galleryUrl } from "@/lib/galleries/lr";
import { deleteGalleryComment } from "../actions";
import { CopyLink } from "../CopyLink";

export async function generateMetadata(props: PageProps<"/admin/galleries/[id]">): Promise<Metadata> {
  const gallery = await galleryById((await props.params).id);
  return { title: gallery?.title ?? "Gallery" };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "Ana, Mom, Someone ×2" */
function namesLine(names: string[]): string {
  const anon = names.filter((n) => n === "Someone").length;
  const named = names.filter((n) => n !== "Someone");
  return [...named, anon ? `Someone${anon > 1 ? ` ×${anon}` : ""}` : null].filter(Boolean).join(", ");
}

export default async function AdminGalleryPage(props: PageProps<"/admin/galleries/[id]">) {
  const { id } = await props.params;
  const detail = await adminGalleryDetail(id);
  if (!detail) notFound();
  const search = await props.searchParams;
  const mismatch = search.delete === "mismatch";
  const tab = mismatch ? "settings" : search.tab === "activity" || search.tab === "settings" ? search.tab : "photos";
  const { gallery, photos, favorites, visitors, comments } = detail;
  const cover = photos.find((p) => p.id === gallery.coverPhotoId);
  const base = `/admin/galleries/${gallery.id}`;
  const byId = new Map(photos.map((p) => [p.id, p]));

  return (
    <AdminPage
      back={{ href: "/admin/galleries", label: "Galleries" }}
      title={gallery.title}
      meta={[
        plural(photos.length, "photo"),
        plural(visitors.length, "visitor"),
        plural(comments.length, "comment"),
        gallery.hasPassword ? "Password" : "Open link",
      ].join(" · ")}
      actions={
        <>
          <div className="w-[min(380px,80vw)]">
            <CopyLink url={galleryUrl(gallery.slug)} />
          </div>
          <a href={`/g/${gallery.slug}`} target="_blank" rel="noreferrer" className={btn("primary")}>
            Open ↗
          </a>
        </>
      }
    >
      <Tabs
        base={base}
        active={tab}
        tabs={[
          { id: "photos", title: "Photos", count: photos.length },
          { id: "activity", title: "Activity", count: visitors.length + comments.length },
          { id: "settings", title: "Settings" },
        ]}
      />

      {tab === "photos" &&
        (photos.length === 0 ? (
          <EmptyState title="No photos yet">Publish photos to this gallery from Lightroom.</EmptyState>
        ) : (
          <ul className="justified m-0 list-none p-0 [--gap:10px] [--row:220px]">
            {photos.map((p) => {
              const fav = favorites[p.id]?.count ?? 0;
              const isCover = p.id === gallery.coverPhotoId;
              return (
                <li key={p.id} style={{ "--ar": p.width / p.height } as React.CSSProperties} className="group">
                  <Image
                    src={p.src}
                    alt={p.alt}
                    width={p.width}
                    height={p.height}
                    sizes="(min-width: 768px) 25vw, 50vw"
                    placeholder="blur"
                    blurDataURL={p.blurDataURL}
                    className="h-auto w-full bg-bg-2"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-2">
                    <span className={`${label} bg-black/60 px-1.5 py-px text-[10px] text-white`}>{pad(p.position)}</span>
                    {isCover && <Badge tone="strong">Cover</Badge>}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-2 pt-8 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    <span className={`${label} text-white`}>♥ {fav}</span>
                    {!isCover && (
                      <form method="post" action={`${base}/cover`}>
                        <input type="hidden" name="photoId" value={p.id} />
                        <button className={`${label} bg-white px-2 py-1 text-[10px] text-black hover:bg-white/80`}>Make cover</button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ))}

      {tab === "activity" && (
        <div className="grid gap-12 xl:grid-cols-[1.3fr_1fr]">
          <Section title="Comments" aside={comments.length} className="mt-0">
            {comments.length === 0 ? (
              <p className="m-0 text-ink-3">No comments yet.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {comments.map((c) => {
                  const p = byId.get(c.photoId);
                  return (
                    <li key={c.id} className="grid grid-cols-[56px_1fr_auto] gap-4 border-b border-line-hair py-4">
                      {p ? (
                        <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="56px" className="size-14 object-cover" />
                      ) : (
                        <span />
                      )}
                      <p className="m-0 min-w-0 text-[14px]">
                        <span className="font-medium">{c.name}</span>
                        <span className={`ml-2 ${label} text-ink-3`}>
                          {p && `${pad(p.position)} · `}
                          {when(c.createdAt)}
                          {c.source === "lightroom" ? " · Lightroom" : ""}
                        </span>
                        <span className="mt-1 block whitespace-pre-wrap text-ink-2">{c.body}</span>
                      </p>
                      <ConfirmButton
                        trigger="Delete"
                        triggerClassName={btn("ghost")}
                        title="Delete this comment?"
                        body={`${c.name}’s comment will be removed from the gallery.`}
                        confirmLabel="Delete comment"
                        action={deleteGalleryComment}
                      >
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="galleryId" value={gallery.id} />
                      </ConfirmButton>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section title="Visitors" aside={visitors.length} className="mt-0">
            {visitors.length === 0 ? (
              <p className="m-0 text-ink-3">Nobody has favorited or commented yet.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {visitors.map((v) => (
                  <li key={v.id} className="border-b border-line-hair py-3 text-[14px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <span>{v.name ?? <span className="text-ink-3">Someone</span>}</span>
                      <span className={`${label} text-ink-3`}>{when(v.lastSeenAt)}</span>
                    </div>
                    <p className={`m-0 mt-1 ${label} text-ink-3`}>
                      {v.favorites} ♥ · {plural(v.comments, "comment")}
                      {v.picksSentAt ? ` · sent ${v.picksCount} picks` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {photos.some((p) => (favorites[p.id]?.count ?? 0) > 0) && (
              <div className="mt-8">
                <h3 className={`m-0 ${label} font-normal text-ink-2`}>Most favorited</h3>
                <ul className="m-0 mt-3 list-none p-0">
                  {[...photos]
                    .filter((p) => (favorites[p.id]?.count ?? 0) > 0)
                    .sort((a, b) => (favorites[b.id]?.count ?? 0) - (favorites[a.id]?.count ?? 0))
                    .slice(0, 8)
                    .map((p) => (
                      <li key={p.id} className="grid grid-cols-[40px_1fr] items-center gap-3 py-1.5 text-[13px]">
                        <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="40px" className="size-10 object-cover" />
                        <span className="min-w-0 truncate text-ink-2">
                          <span className="font-mono text-ink">
                            {pad(p.position)} · ♥ {favorites[p.id]?.count}
                          </span>{" "}
                          {namesLine(favorites[p.id]?.names ?? [])}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </Section>
        </div>
      )}

      {tab === "settings" && (
        <div className="max-w-2xl">
          <Section title="Link preview cover">
            <p className="m-0 text-[14px] text-ink-2">
              {cover
                ? `Photo ${pad(cover.position)}, ${gallery.coverSource === "site" ? "chosen here" : "from the “cover” keyword in Lightroom"}.`
                : "The first photo. Hover a photo on the Photos tab and choose Make cover."}
              {gallery.hasPassword && " This gallery has a password, so shared links show no photo."}
            </p>
            {cover && (
              <form method="post" action={`${base}/cover`} className="mt-3">
                <input type="hidden" name="photoId" value="" />
                <button className={btn("quiet")}>Use first photo</button>
              </form>
            )}
          </Section>

          <Section title="Sharing">
            <p className="m-0 text-[14px] text-ink-2">
              {gallery.hasPassword ? "Password protected" : "Anyone with the link"} · downloads{" "}
              {gallery.allowDownloads ? "on" : "off"} · names {gallery.showNames ? "shown to" : "hidden from"} visitors. Change
              these in Lightroom’s gallery settings.
            </p>
          </Section>

          <section id="delete" className="mt-12 border border-accent/50 p-5">
            <h2 className={`m-0 ${label} font-normal text-accent`}>Delete this gallery</h2>
            <p className="mt-3 mb-0 text-[14px] text-ink-2">
              Removes the gallery for good: its link stops working, and its {plural(photos.length, "photo")},{" "}
              {plural(visitors.length, "visitor")}, favorites and {plural(comments.length, "comment")} are deleted. The photos stay in
              your Lightroom catalog. Delete the collection in Lightroom too, or the next Publish creates this gallery again.
            </p>
            {mismatch && <Notice tone="danger">The title you typed didn’t match, so nothing was deleted.</Notice>}
            <form method="post" action={`${base}/delete`} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="flex min-w-[16rem] flex-1 flex-col gap-1.5 text-[14px]">
                <span className="text-ink-2">
                  Type <strong className="text-ink">{gallery.title}</strong> to confirm
                </span>
                <input name="confirm" required autoComplete="off" className={input} />
              </label>
              <button className={btn("danger", "py-2.5")}>Delete forever</button>
            </form>
          </section>
        </div>
      )}

      {tab === "photos" && photos.length > 0 && (
        <p className={`mt-6 ${label} text-ink-3`}>
          Order follows capture time. <Link href={`${base}?tab=activity`} className="underline">See who favorited what →</Link>
        </p>
      )}
    </AdminPage>
  );
}
