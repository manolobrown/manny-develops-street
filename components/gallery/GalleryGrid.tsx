"use client";

import Link from "next/link";
import { useState } from "react";
import { Photo } from "@/components/photo/Photo";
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
};

const pad = (n: number) => String(n).padStart(2, "0");

/** The gallery's photos with a heart on each, and an All / Favorites filter. */
export function GalleryGrid({ photos }: { photos: GridPhoto[] }) {
  const { slug, favorites, showNames } = useGallery();
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const mine = photos.filter((p) => favorites[p.id]?.mine);
  const shown = filter === "mine" ? mine : photos;

  const tab = (active: boolean) =>
    `py-1 transition-colors ${active ? "text-ink border-b border-ink" : "text-ink-3 hover:text-ink border-b border-transparent"}`;

  return (
    <section aria-label="Photos" className="px-pad pb-pad-y">
      <div
        role="tablist"
        aria-label="Show"
        className="mb-8 flex items-center gap-6 border-b border-line-soft pb-3 font-mono text-[11px] uppercase tracking-[0.08em]"
      >
        <button role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")} className={tab(filter === "all")}>
          All <span className="tabular-nums">{pad(photos.length)}</span>
        </button>
        <button role="tab" aria-selected={filter === "mine"} onClick={() => setFilter("mine")} className={tab(filter === "mine")}>
          <span aria-hidden>♥</span> My favorites <span className="tabular-nums">{pad(mine.length)}</span>
        </button>
      </div>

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
      <ol className="m-0 flex list-none flex-wrap gap-x-4 gap-y-8 p-0 [--row:220px] sm:[--row:260px] lg:[--row:300px]">
        {shown.map((p) => {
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
        })}
        {/* Keeps the last row from stretching a few photos across the whole width. */}
        <li aria-hidden className="h-0" style={{ flex: "1000 1 0px" }} />
      </ol>
    </section>
  );
}
