"use client";

import { useEffect, useState } from "react";
import { useGallery } from "./GalleryState";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Slim bar that sticks to the top once the cover has scrolled away: title,
 * All / Favorites, copy link and who you're viewing as. Later phases add
 * slideshow and download here.
 */
export function GalleryToolbar({ title, total }: { title: string; total: number }) {
  const { slug, favorites, filter, setFilter, visitorName, openNamePrompt, allowDownloads } = useGallery();
  const [copied, setCopied] = useState(false);
  const mine = Object.values(favorites).filter((f) => f.mine).length;

  const tab = (active: boolean) =>
    `py-1 border-b transition-colors ${active ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink"}`;
  const label = "font-mono text-[11px] uppercase tracking-[0.08em]";

  return (
    <div
      data-gallery-toolbar
      className={`sticky top-0 z-30 border-b border-line-soft bg-bg/90 px-pad backdrop-blur-md ${label}`}
    >
      <div className="flex min-h-12 flex-wrap items-center gap-x-6 gap-y-1 py-2">
        <span className="mr-auto max-w-[40ch] truncate text-ink normal-case tracking-normal font-sans text-sm font-medium">
          {title}
        </span>
        <div role="tablist" aria-label="Show" className="flex items-center gap-5">
          <button
            role="tab"
            aria-selected={filter === "all"}
            onClick={() => setFilter("all")}
            className={tab(filter === "all")}
          >
            All <span className="tabular-nums">{pad(total)}</span>
          </button>
          <button
            role="tab"
            aria-selected={filter === "mine"}
            onClick={() => {
              setFilter("mine");
              document.getElementById("photos")?.scrollIntoView({ block: "start" });
            }}
            className={tab(filter === "mine")}
          >
            <span aria-hidden className={mine ? "text-accent" : ""}>
              ♥
            </span>{" "}
            Favorites <span className="tabular-nums">{pad(mine)}</span>
          </button>
        </div>
        {allowDownloads && <DownloadMenu slug={slug} total={total} favorites={mine} />}
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(window.location.origin + window.location.pathname).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          }}
          className="text-ink-3 hover:text-ink"
        >
          <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
        </button>
        <button type="button" onClick={() => openNamePrompt()} className="text-ink-3 hover:text-ink">
          {visitorName ? (
            <>
              <span className="normal-case text-ink">{visitorName}</span> · Change
            </>
          ) : (
            "Add your name"
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * Download the whole gallery or your favorites as one zip. Plain links: the
 * zip streams as it's built, so the browser's own download progress shows.
 */
function DownloadMenu({ slug, total, favorites }: { slug: string; total: number; favorites: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest("[data-download-menu]"))) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const item = "block px-4 py-3 text-ink hover:bg-ink hover:text-bg";
  return (
    <div data-download-menu className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="text-ink-3 hover:text-ink"
      >
        <span aria-hidden>↓</span> Download
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-2 min-w-56 border border-line bg-bg shadow-xl">
          <a role="menuitem" href={`/api/g/${slug}/download?set=all`} download className={item} onClick={() => setOpen(false)}>
            All photos <span className="tabular-nums text-ink-3">({total})</span>
          </a>
          {favorites > 0 ? (
            <a
              role="menuitem"
              href={`/api/g/${slug}/download?set=favorites`}
              download
              className={item}
              onClick={() => setOpen(false)}
            >
              My favorites <span className="tabular-nums text-ink-3">({favorites})</span>
            </a>
          ) : (
            <span className="block px-4 py-3 text-ink-3">My favorites (none yet)</span>
          )}
          <p className="m-0 border-t border-line-soft px-4 py-2 normal-case tracking-normal font-sans text-xs text-ink-3">
            One zip file, full size.
          </p>
        </div>
      )}
    </div>
  );
}

/** Small "Back to top" button that appears after scrolling a long gallery. */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > window.innerHeight * 2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
      className="fixed right-4 bottom-4 z-30 border border-line bg-bg/90 px-4 py-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink backdrop-blur-md hover:bg-ink hover:text-bg"
    >
      <span aria-hidden>↑</span> Top
    </button>
  );
}
