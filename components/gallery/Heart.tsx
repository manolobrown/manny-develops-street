"use client";

import { useGallery } from "./GalleryState";

/**
 * Favorite toggle.
 * - "overlay": on a grid photo, top-right, 44px target on a dark disc. Shows on
 *   hover/focus with a mouse, always on touch screens, and always once favorited.
 * - "viewer": in the dark photo viewer, with the count.
 * - "page": inline text with the count (theme colors).
 */
export function Heart({ photoId, tone = "page" }: { photoId: string; tone?: "page" | "viewer" | "overlay" }) {
  const { favorites, toggleFavorite, maybeAskName, showNames } = useGallery();
  const fav = favorites[photoId] ?? { count: 0, mine: false };
  const names = showNames && fav.names?.length ? fav.names.join(", ") : undefined;
  const label = `${fav.mine ? "Remove from favorites" : "Add to favorites"}${
    fav.count ? `, ${fav.count} ${fav.count === 1 ? "favorite" : "favorites"}` : ""
  }`;
  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const wasMine = fav.mine;
    await toggleFavorite(photoId);
    if (!wasMine) maybeAskName();
  };

  if (tone === "overlay") {
    return (
      <button
        type="button"
        data-heart-overlay
        aria-pressed={fav.mine}
        aria-label={label}
        title={names}
        onClick={onClick}
        className={`absolute top-2 right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-[20px] leading-none text-white backdrop-blur-sm transition-opacity duration-200 focus-visible:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100 ${
          fav.mine ? "opacity-100" : "opacity-0"
        }`}
      >
        <span aria-hidden className={fav.mine ? "text-accent" : ""}>
          {fav.mine ? "♥" : "♡"}
        </span>
      </button>
    );
  }

  const base =
    tone === "viewer"
      ? "min-h-11 min-w-11 justify-center px-3 text-white hover:text-white/70"
      : fav.mine
        ? "text-accent"
        : "text-ink-2 hover:text-ink";
  return (
    <button
      type="button"
      aria-pressed={fav.mine}
      aria-label={label}
      title={names}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] tabular-nums transition-colors ${base}`}
    >
      <span aria-hidden className={`text-[15px] leading-none ${fav.mine ? "text-accent" : ""}`}>
        {fav.mine ? "♥" : "♡"}
      </span>
      {fav.count > 0 && <span>{fav.count}</span>}
    </button>
  );
}
