"use client";

import Link from "next/link";
import { Fragment } from "react";
import { Photo } from "@/components/photo/Photo";
import { groupIntoMoments, momentTime } from "@/lib/galleries/moments";
import { useGallery } from "./GalleryState";
import { Heart } from "./Heart";
import { SendPicks } from "./SendPicks";

export type GridPhoto = {
  id: string;
  src: string;
  width: number;
  height: number;
  blurDataURL: string;
  alt: string;
  position: number;
  capturedAt?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The gallery's photos with a heart on each. In "All", photos are grouped into
 * moments by gaps in capture time (headings only when there are 2 or more);
 * in "Favorites" they're one list. The filter lives in the toolbar.
 */
export function GalleryGrid({ photos }: { photos: GridPhoto[] }) {
  const { slug, favorites, showNames, filter } = useGallery();
  const shown = filter === "mine" ? photos.filter((p) => favorites[p.id]?.mine) : photos;
  const moments = filter === "mine" ? [{ index: 1, startsAt: null, items: shown }] : groupIntoMoments(shown);
  const headed = moments.length > 1;

  const tile = (p: GridPhoto) => {
    const names = showNames ? favorites[p.id]?.names : undefined;
    const count = favorites[p.id]?.count ?? 0;
    const ratio = p.width / p.height;
    return (
      <li key={p.id} className="group relative min-w-0" style={{ flex: `${ratio} 1 calc(var(--row) * ${ratio})` }}>
        <Link href={`/g/${slug}/${p.id}`} className="block" aria-label={`Open photo ${pad(p.position)}`}>
          <Photo
            photo={p}
            sizes="(min-width: 1024px) 40vw, (min-width: 640px) 60vw, 100vw"
            className="w-full transition-opacity duration-[260ms] group-hover:opacity-90"
          />
        </Link>
        <Heart photoId={p.id} tone="overlay" />
        {count > 0 && (
          <p className="mt-1.5 mb-0 flex justify-end gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
            {names && names.length > 0 && (
              <span className="truncate normal-case tracking-normal font-sans text-xs">
                <span className="sr-only">Favorited by </span>
                {names.join(", ")}
              </span>
            )}
            <span className="shrink-0 tabular-nums">
              <span aria-hidden>♥</span> {count}
            </span>
          </p>
        )}
      </li>
    );
  };

  return (
    <section id="photos" aria-label="Photos" className="scroll-mt-16 px-pad pt-8 pb-pad-y">
      {filter === "mine" && shown.length > 0 && <SendPicks count={shown.length} />}
      {shown.length === 0 && (
        <p className="py-16 text-center text-ink-3">
          {filter === "mine" ? "Tap ♡ on a photo to add it to your favorites." : "No photos in this gallery yet."}
        </p>
      )}

      {/*
        Justified rows: photos run left to right in order, and each row fills
        the width. A tile grows in proportion to its aspect ratio, so every
        photo in a row ends up the same height and nothing is cropped.
      */}
      {moments.map((m) => (
        <Fragment key={m.index}>
          {headed && (
            <h2 className="mt-10 mb-5 border-t border-line-soft pt-4 font-mono text-[11px] font-normal uppercase tracking-[0.08em] text-ink-3 first:mt-0">
              {`Moment ${pad(m.index)}${m.startsAt ? ` · ${momentTime(m.startsAt)}` : ""} · ${m.items.length} ${m.items.length === 1 ? "photo" : "photos"}`}
            </h2>
          )}
          <ol className="m-0 flex list-none flex-wrap gap-x-4 gap-y-6 p-0 [--row:220px] sm:[--row:260px] lg:[--row:300px]">
            {m.items.map(tile)}
            {/* Keeps the last row from stretching a few photos across the whole width. */}
            <li aria-hidden className="h-0" style={{ flex: "1000 1 0px" }} />
          </ol>
        </Fragment>
      ))}
    </section>
  );
}
