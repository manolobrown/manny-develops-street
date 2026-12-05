"use client";

import Link from "next/link";
import { Fragment } from "react";
import { Photo } from "@/components/photo/Photo";
import { groupIntoMoments, momentTime } from "@/lib/galleries/moments";
import { useGallery } from "./GalleryState";
import { Heart } from "./Heart";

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
    const ratio = p.width / p.height;
    return (
      <li key={p.id} className="min-w-0" style={{ flex: `${ratio} 1 calc(var(--row) * ${ratio})` }}>
        <Link href={`/g/${slug}/${p.id}`} className="group block">
          <Photo
            photo={p}
            sizes="(min-width: 1024px) 40vw, (min-width: 640px) 60vw, 100vw"
            className="w-full transition-opacity duration-[260ms] group-hover:opacity-90"
          />
        </Link>
        <div className="mt-2 flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
          <span className="tabular-nums">{pad(p.position)}</span>
          <Heart photoId={p.id} />
        </div>
        {names && names.length > 0 && (
          <p className="mt-1 text-right text-xs text-ink-3">
            <span className="sr-only">Favorited by </span>
            {names.join(", ")}
          </p>
        )}
      </li>
    );
  };

  return (
    <section id="photos" aria-label="Photos" className="scroll-mt-16 px-pad pt-8 pb-pad-y">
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
          <ol className="m-0 flex list-none flex-wrap gap-x-4 gap-y-8 p-0 [--row:220px] sm:[--row:260px] lg:[--row:300px]">
            {m.items.map(tile)}
            {/* Keeps the last row from stretching a few photos across the whole width. */}
            <li aria-hidden className="h-0" style={{ flex: "1000 1 0px" }} />
          </ol>
        </Fragment>
      ))}
    </section>
  );
}
