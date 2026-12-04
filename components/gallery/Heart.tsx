"use client";

import { useGallery } from "./GalleryState";

/**
 * Favorite toggle with its count. `tone` matches the surface: "page" on the
 * gallery grid (theme colors), "viewer" on the dark photo viewer.
 */
export function Heart({ photoId, tone = "page" }: { photoId: string; tone?: "page" | "viewer" }) {
  const { favorites, toggleFavorite, maybeAskName, showNames } = useGallery();
  const fav = favorites[photoId] ?? { count: 0, mine: false };
  const names = showNames && fav.names?.length ? fav.names.join(", ") : undefined;
  const base =
    tone === "viewer" ? "text-white hover:text-white/70" : fav.mine ? "text-accent" : "text-ink-2 hover:text-ink";

  return (
    <button
      type="button"
      aria-pressed={fav.mine}
      aria-label={`${fav.mine ? "Remove from favorites" : "Add to favorites"}${fav.count ? `, ${fav.count} ${fav.count === 1 ? "favorite" : "favorites"}` : ""}`}
      title={names}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const wasMine = fav.mine;
        await toggleFavorite(photoId);
        if (!wasMine) maybeAskName();
      }}
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] tabular-nums transition-colors ${base}`}
    >
      <span aria-hidden className={`text-[15px] leading-none ${fav.mine ? "text-accent" : ""}`}>
        {fav.mine ? "♥" : "♡"}
      </span>
      {fav.count > 0 && <span>{fav.count}</span>}
    </button>
  );
}
