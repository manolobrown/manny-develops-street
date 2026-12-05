"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Photo } from "@/lib/photos";
import { prefersReducedMotion, takeOrigin } from "@/lib/viewer-origin";
import { Comments } from "./Comments";
import { ShareMenu } from "./ShareMenu";

export type ViewerPhoto = Pick<
  Photo,
  "id" | "label" | "src" | "width" | "height" | "blurDataURL" | "alt" | "caption" | "place" | "year" | "printId"
>;

type Props = {
  /** Where frames live and where closing a "page" viewer goes, e.g. /work/after-dark or /g/<slug>. */
  basePath: string;
  /** Series or gallery title, for the top bar, aria label and document title. */
  title: string;
  photos: ViewerPhoto[];
  /** The frame to open on. Stepping is handled locally from here. */
  index: number;
  /**
   * "modal" — opened from a gallery via an intercepted route; closing goes
   * back in history to the gallery underneath.
   * "page" — a direct/shared link; closing navigates to the series.
   * In both, stepping updates the URL in place (history.replaceState) so a
   * refresh or shared link still lands on the right frame.
   */
  mode: "modal" | "page";
  /** "full": native share sheet + social links (portfolio). "copy": copy link only (private galleries). */
  share?: "full" | "copy";
  /** Comments endpoint and whether new comments wait for approval. Defaults to the portfolio's. */
  comments?: { endpoint: (photoId: string) => string; moderated: boolean; onPosted?: () => void };
  /** Extra controls next to Comments and Share, e.g. a favorite heart or download link. */
  extraControls?: (photo: ViewerPhoto) => ReactNode;
  /** Accessible name of the filmstrip. */
  filmstripLabel?: string;
  /** Double-tap (touch) or double-click on the photo, e.g. to favorite it. */
  onPhotoDoubleTap?: (photo: ViewerPhoto) => void;

  // ── Gallery layout (all optional; the portfolio uses none of them) ──
  /** Icon actions in the top bar (from md up), in place of the title link. */
  topActions?: (photo: ViewerPhoto) => ReactNode;
  /** Large-target action bar under the photo on phones (below md). */
  bottomBar?: (photo: ViewerPhoto) => ReactNode;
  /** false: the strip under the photo shows only its details (actions live elsewhere). */
  stripActions?: boolean;
  /** A panel beside the stage from lg up (e.g. comments); it's responsible for its own phone layout. */
  sidePanel?: ReactNode;
  sidePanelOpen?: boolean;
  /** Render only this many thumbnails either side of the current one (long galleries). */
  filmstripWindow?: number;
  /** Hide the filmstrip on phones, where swiping steps. */
  filmstripHiddenOnPhones?: boolean;
  /** Called whenever the viewer moves to another frame (arrows, swipe, filmstrip, slideshow). */
  onStep?: (photo: ViewerPhoto) => void;
  /** Slideshow: steps every intervalMs while playing; chrome fades out when idle; Space toggles. */
  autoplay?: { playing: boolean; onToggle: () => void; intervalMs?: number };
};

// The photo fills the stage (full width on every screen), so ask for full-width sources.
const VIEW_SIZES = "100vw";
const EASE = "cubic-bezier(0.2, 0.6, 0.2, 1)";
const ZOOM_MS = 420;
const FADE_MS = 200;
const CROSSFADE_MS = 320;
// Crossfade: the incoming frame fades in on top; the outgoing one starts
// fading a beat later so the overlap never dips to black.
const FADE_IN = { duration: 460, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };
const FADE_OUT = { duration: 340, delay: 180, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };

type Slot = { photo: ViewerPhoto; token: number } | null;

const pad = (n: number) => String(n).padStart(2, "0");

type Rect = { left: number; top: number; width: number; height: number };

/** Transform that makes an element sitting at `to` appear at `from`. */
function flip(from: Rect, to: Rect) {
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

/** The gallery tile for a photo, if it's on the page under the viewer. */
function findTile(src: string, dialog: HTMLElement | null): HTMLImageElement | null {
  const tiles = document.querySelectorAll<HTMLImageElement>(`img[data-photo="${CSS.escape(src)}"]`);
  for (const t of tiles) {
    if (dialog?.contains(t)) continue;
    const r = t.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return t;
  }
  return null;
}

export function Viewer({
  basePath,
  title,
  photos,
  index: initialIndex,
  mode,
  share = "full",
  comments,
  extraControls,
  filmstripLabel = "Frames in this series",
  onPhotoDoubleTap,
  topActions,
  bottomBar,
  stripActions = true,
  sidePanel,
  sidePanelOpen = false,
  filmstripWindow,
  filmstripHiddenOnPhones = false,
  onStep,
  autoplay,
}: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const touchX = useRef<number | null>(null);
  const lastTap = useRef(0);
  const closing = useRef(false);

  const [index, setIndex] = useState(initialIndex);

  // Two persistent image slots. The visible ("front") one is never remounted;
  // the next frame loads into the other slot, decodes, then crossfades in.
  const [slots, setSlots] = useState<[Slot, Slot]>([{ photo: photos[initialIndex], token: 0 }, null]);
  const slotEls = useRef<(HTMLDivElement | null)[]>([null, null]);
  const imgEls = useRef<(HTMLImageElement | null)[]>([null, null]);
  const front = useRef(0);
  const frontPhoto = useRef(photos[initialIndex]);
  const pendingToken = useRef<number | null>(null);
  const fading = useRef<{ incoming: number; anims: Animation[] } | null>(null);
  const tokenSeq = useRef(0);

  const total = photos.length;
  const photo = photos[index];
  const prevIndex = (index - 1 + total) % total;
  const nextIndex = (index + 1) % total;
  const prev = photos[prevIndex];
  const next = photos[nextIndex];

  /** Make slot k the visible one, with no animation left running. */
  const settle = useCallback((k: number) => {
    fading.current = null;
    front.current = k;
    const inEl = slotEls.current[k];
    const outEl = slotEls.current[1 - k];
    if (inEl) inEl.style.opacity = "1";
    if (outEl) outEl.style.opacity = "0";
  }, []);

  /** Jump any running crossfade to its end, so a new step starts clean. */
  const finishFade = useCallback(() => {
    const f = fading.current;
    if (!f) return;
    for (const a of f.anims) a.cancel();
    settle(f.incoming);
  }, [settle]);

  const crossfadeTo = useCallback(
    (k: number, p: ViewerPhoto) => {
      frontPhoto.current = p;
      const inEl = slotEls.current[k];
      const outEl = slotEls.current[1 - k];
      if (!inEl || !outEl || prefersReducedMotion()) return settle(k);
      inEl.style.zIndex = "2";
      outEl.style.zIndex = "1";
      const anims = [
        inEl.animate([{ opacity: 0 }, { opacity: 1 }], { ...FADE_IN, fill: "forwards" }),
        outEl.animate([{ opacity: 1 }, { opacity: 0 }], { ...FADE_OUT, fill: "forwards" }),
      ];
      fading.current = { incoming: k, anims };
      Promise.all(anims.map((a) => a.finished))
        .then(() => {
          if (fading.current?.anims !== anims) return;
          settle(k);
          for (const a of anims) a.cancel();
        })
        .catch(() => {});
    },
    [settle],
  );

  const chrome = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("[data-chrome]") ?? []);

  // ── Close: shrink back into the tile (or fade), then navigate ────────────
  const close = useCallback(async () => {
    if (closing.current) return;
    closing.current = true;
    const navigate = () => (mode === "modal" ? router.back() : router.push(basePath));

    if (prefersReducedMotion()) return navigate();

    finishFade();
    const img = imgEls.current[front.current];
    const tile = mode === "modal" ? findTile(frontPhoto.current.src, dialogRef.current) : null;
    const fades = [backdropRef.current, ...chrome()]
      .filter((el): el is HTMLElement => !!el)
      .map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS + 80, easing: EASE, fill: "forwards" }));

    if (img && tile) {
      // Bring the tile into view under the (still opaque) backdrop, and keep
      // that scroll position once the history entry pops.
      tile.scrollIntoView({ block: "nearest" });
      const y = window.scrollY;
      window.addEventListener("popstate", () => requestAnimationFrame(() => window.scrollTo(0, y)), { once: true });
      const from = img.getBoundingClientRect();
      const to = tile.getBoundingClientRect();
      img.style.transformOrigin = "0 0";
      await img.animate([{ transform: "none" }, { transform: flip(to, from) }], {
        duration: ZOOM_MS - 60,
        easing: EASE,
        fill: "forwards",
      }).finished;
    } else {
      if (img) img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: EASE, fill: "forwards" });
      await Promise.all(fades.map((a) => a.finished));
    }
    navigate();
  }, [finishFade, mode, router, basePath]);

  // ── Step: crossfade in place and update the URL without navigating ───────
  const step = useCallback(
    (i: number) => {
      if (closing.current || i === index) return;
      const p = photos[i];
      finishFade();
      // Load the frame into the hidden slot; onLoad → decode → crossfade.
      const back = 1 - front.current;
      const token = ++tokenSeq.current;
      pendingToken.current = token;
      const backEl = slotEls.current[back];
      if (backEl) backEl.style.opacity = "0";
      setSlots((s) => {
        const n: [Slot, Slot] = [s[0], s[1]];
        n[back] = { photo: p, token };
        return n;
      });
      setIndex(i);
      onStep?.(p);
      window.history.replaceState(null, "", `${basePath}/${p.id}`);
      document.title = `${p.label} · ${title} · Manuel Peña`;
    },
    [finishFade, index, photos, basePath, title, onStep],
  );

  // ── Open: zoom out of the clicked tile, or fade up ────────────────────────
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const img = imgEls.current[0];
    const backdrop = backdropRef.current;
    if (!dialog || !img || !backdrop) return;
    const origin = takeOrigin(photos[initialIndex].src);
    if (prefersReducedMotion()) return;

    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ZOOM_MS, easing: EASE });
    for (const el of chrome()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CROSSFADE_MS, delay: 140, easing: EASE, fill: "backwards" });
    }

    if (!origin) {
      img.animate([{ opacity: 0, transform: "scale(0.98)" }, { opacity: 1, transform: "none" }], {
        duration: CROSSFADE_MS + 80,
        easing: EASE,
      });
      return;
    }

    // A ghost of the already-loaded tile image flies from the tile to where the
    // full image will sit, then dissolves into it once that has loaded.
    const to = img.getBoundingClientRect();
    if (to.width === 0 || to.height === 0) return;
    const ghost = document.createElement("img");
    ghost.src = origin.imgSrc;
    ghost.alt = "";
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${to.left}px`,
      top: `${to.top}px`,
      width: `${to.width}px`,
      height: `${to.height}px`,
      transformOrigin: "0 0",
      pointerEvents: "none",
      zIndex: "1",
    });
    dialog.appendChild(ghost);
    img.style.opacity = "0";

    let cancelled = false;
    ghost
      .animate([{ transform: flip(origin.rect, to) }, { transform: "none" }], { duration: ZOOM_MS, easing: EASE })
      .finished.then(async () => {
        if (cancelled) return;
        if (!img.complete) await new Promise((r) => img.addEventListener("load", r, { once: true }));
        if (cancelled) return;
        img.style.opacity = "";
        await ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: EASE }).finished;
        ghost.remove();
      })
      .catch(() => ghost.remove());
    return () => {
      cancelled = true;
      ghost.remove();
      img.style.opacity = "";
    };
    // Runs once, for the frame the viewer opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remember what had focus and lock scroll; on unmount, return focus to the
  // tile of the frame being viewed (or whatever had focus before).
  const currentSrc = useRef(photo.src);
  useEffect(() => {
    currentSrc.current = photo.src;
  }, [photo.src]);
  useEffect(() => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      const tileLink = findTile(currentSrc.current, dialog)?.closest("a");
      (tileLink ?? returnFocusRef.current)?.focus?.({ preventScroll: true });
    };
  }, []);

  // Slideshow: advance on a timer while playing (always to the frame after the current one).
  const advance = useRef<() => void>(() => {});
  useEffect(() => {
    advance.current = () => step(nextIndex);
  }, [step, nextIndex]);
  const playing = autoplay?.playing ?? false;
  const intervalMs = autoplay?.intervalMs ?? 5000;
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => advance.current(), intervalMs);
    return () => window.clearInterval(t);
  }, [playing, intervalMs]);

  // While playing, the chrome fades away after 3s without pointer movement.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let t = window.setTimeout(() => setIdle(true), 3000);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), 3000);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      setIdle(false);
    };
  }, [playing]);

  // Keyboard: Esc closes, arrows step, Tab is trapped inside the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (closing.current) return;
      // Typing in the comment form: leave arrow keys to the text field.
      const t = e.target;
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && t instanceof Element && t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === " " && autoplay && !(e.target instanceof Element && e.target.closest("input, textarea, button, a"))) {
        e.preventDefault();
        autoplay.onToggle();
      } else if (e.key === "ArrowRight") {
        step(nextIndex);
      } else if (e.key === "ArrowLeft") {
        step(prevIndex);
      } else if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, step, nextIndex, prevIndex, autoplay]);

  // Warm the cache for the neighbours so stepping feels instant.
  useEffect(() => {
    for (const p of [prev, next]) {
      const { props } = getImageProps({ src: p.src, alt: "", width: p.width, height: p.height, sizes: VIEW_SIZES });
      const img = new window.Image();
      if (props.sizes) img.sizes = props.sizes;
      if (props.srcSet) img.srcset = props.srcSet;
      img.src = props.src;
    }
  }, [prev, next]);

  // Keep the active filmstrip thumb in view.
  useEffect(() => {
    dialogRef.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [index]);

  const meta = [photo.label, photo.place, photo.year].filter(Boolean).join(" · ");
  // Long galleries render only the thumbnails around the current frame.
  const visibleThumbs = (
    filmstripWindow ? photos.slice(Math.max(0, index - filmstripWindow), index + filmstripWindow + 1) : photos
  ).map((p) => ({ p, i: photos.indexOf(p) }));
  /**
   * Fill the stage as far as the photo's aspect ratio allows: as wide as the
   * slot, unless that would be taller than the slot (container query units
   * on the slot). The element's box is exactly the visible photo, which the
   * zoom-in/out animations measure. Small files are scaled up to fit.
   */
  const fitStyle = (p: ViewerPhoto) => ({
    width: `min(100cqw, calc(100cqh * ${p.width / p.height}))`,
    height: "auto",
  });

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${title}, frame ${index + 1} of ${total}`}
      tabIndex={-1}
      data-viewer-idle={playing && idle ? "true" : undefined}
      className={`fixed inset-0 z-[100] grid grid-rows-[auto_1fr_auto_auto] text-white outline-none ${
        sidePanel && sidePanelOpen ? "lg:grid-cols-[minmax(0,1fr)_400px]" : ""
      }`}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) return step(dx < 0 ? nextIndex : prevIndex);
        // Double-tap on the photo itself (not on controls).
        const onPhoto = e.target instanceof Element && e.target.closest("[data-viewer-stage]") && !e.target.closest("button, a");
        if (!onPhotoDoubleTap || !onPhoto) return;
        const now = Date.now();
        if (now - lastTap.current < 300) {
          lastTap.current = 0;
          onPhotoDoubleTap(photo);
        } else {
          lastTap.current = now;
        }
      }}
    >
      <div ref={backdropRef} aria-hidden className="absolute inset-0 -z-10 bg-viewer" />

      {/* Top bar */}
      <div
        data-chrome
        className="grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3 font-mono text-[11px] uppercase tracking-[0.08em] text-white/70 md:px-6 lg:col-start-1"
      >
        <button
          type="button"
          onClick={close}
          className="inline-flex items-center gap-2 justify-self-start py-2 text-white hover:text-white/70"
        >
          <span aria-hidden>✕</span> Close
        </button>
        <span aria-live="polite" className="tabular-nums">
          {pad(index + 1)} / {pad(total)}
        </span>
        {topActions ? (
          <div data-viewer-actions className="hidden items-center justify-self-end md:flex">
            {topActions(photo)}
          </div>
        ) : (
          <Link href={basePath} className="hidden justify-self-end py-2 hover:text-white sm:inline">
            {title}
          </Link>
        )}
      </div>

      {/* Stage: two stacked slots; the next frame crossfades in over the current one */}
      <div
        data-viewer-stage
        className="relative grid min-h-0 grid-cols-1 grid-rows-1 px-4 select-none md:px-20 lg:col-start-1"
        onDoubleClick={(e) => {
          if (onPhotoDoubleTap && !(e.target instanceof Element && e.target.closest("button, a"))) onPhotoDoubleTap(photo);
        }}
      >
        {slots.map((slot, k) => (
          <div
            key={k}
            ref={(el) => {
              slotEls.current[k] = el;
            }}
            aria-hidden={slot?.photo.src !== photo.src || undefined}
            className="col-start-1 row-start-1 flex min-h-0 items-center justify-center [container-type:size] [will-change:opacity]"
          >
            {slot && (
              <Image
                key={`${slot.photo.src}:${slot.token}`}
                ref={(el) => {
                  imgEls.current[k] = el;
                }}
                data-token={slot.token}
                src={slot.photo.src}
                alt={slot.photo.alt}
                width={slot.photo.width}
                height={slot.photo.height}
                sizes={VIEW_SIZES}
                priority={slot.token === 0}
                // Blur placeholder only for the frame the viewer opened on; after
                // that, the previous frame stays up until the next is decoded.
                placeholder={slot.token === 0 ? "blur" : "empty"}
                blurDataURL={slot.photo.blurDataURL}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  const token = Number(img.dataset.token);
                  if (token !== pendingToken.current) return;
                  // Decode off the main thread before fading, so the fade
                  // doesn't stall on the first painted frame.
                  img
                    .decode()
                    .catch(() => {})
                    .then(() => {
                      if (token !== pendingToken.current) return; // stepped again meanwhile
                      pendingToken.current = null;
                      crossfadeTo(k, slot.photo);
                    });
                }}
                className="block"
                style={fitStyle(slot.photo)}
              />
            )}
          </div>
        ))}
        {total > 1 && (
          <>
            <button
              type="button"
              data-chrome
              onClick={() => step(prevIndex)}
              aria-label={`Previous frame, ${prev.label}`}
              className="absolute left-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center border border-white/20 text-white/80 transition-colors hover:border-white hover:text-white md:flex"
            >
              ←
            </button>
            <button
              type="button"
              data-chrome
              onClick={() => step(nextIndex)}
              aria-label={`Next frame, ${next.label}`}
              className="absolute right-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center border border-white/20 text-white/80 transition-colors hover:border-white hover:text-white md:flex"
            >
              →
            </button>
          </>
        )}
      </div>

      {/* Contact-sheet strip */}
      <div
        data-chrome
        className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 pt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-white/60 md:px-6 lg:col-start-1"
      >
        <span key={photo.src} className="text-white motion-safe:animate-[fade-in_var(--dur-base)_var(--ease-editorial)]">
          {meta}
        </span>
        {photo.caption && <span className="normal-case tracking-normal text-white/80">{photo.caption}</span>}
        {stripActions && (
        <span className="ml-auto inline-flex items-baseline gap-6">
          {/* Keyed by frame so stepping resets them and loads the new frame's comments. */}
          {extraControls?.(photo)}
          <Comments
            key={`c-${photo.id}`}
            photoId={photo.id}
            label={photo.label}
            endpoint={comments?.endpoint(photo.id)}
            moderated={comments?.moderated ?? true}
            onPosted={comments?.onPosted}
          />
          <ShareMenu
            key={photo.id}
            variant={share}
            href={`${basePath}/${photo.id}`}
            imageSrc={photo.src}
            title={`${photo.label} · ${title}`}
            description={photo.alt}
            photoId={photo.id}
          />
          {photo.printId && (
            <Link
              href={`/contact?type=print&id=${photo.printId}`}
              className="inline-flex items-center gap-2 text-white hover:text-white/70"
            >
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
              Available as a print
            </Link>
          )}
        </span>
        )}
      </div>

      {bottomBar && (
        <div data-chrome data-viewer-bottom-bar className="flex items-stretch justify-around border-t border-white/10 px-2 md:hidden">
          {bottomBar(photo)}
        </div>
      )}

      {/* Filmstrip */}
      <nav
        data-chrome
        aria-label={filmstripLabel}
        className={`overflow-x-auto px-4 pb-4 pt-3 md:px-6 lg:col-start-1 ${filmstripHiddenOnPhones ? "hidden md:block" : ""}`}
      >
        <ol className="m-0 flex list-none gap-1.5 p-0">
          {visibleThumbs.map(({ p, i }) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                onClick={() => step(i)}
                aria-current={i === index ? "true" : undefined}
                aria-label={`Frame ${p.label}`}
                className={`block h-12 cursor-pointer border p-0 transition-[opacity,border-color] duration-[320ms] ease-editorial ${
                  i === index ? "border-white opacity-100" : "border-transparent opacity-50 hover:opacity-90"
                }`}
              >
                <Image src={p.src} alt="" width={p.width} height={p.height} sizes="80px" className="h-full w-auto" />
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {sidePanel && sidePanelOpen && <div className="lg:col-start-2 lg:row-span-5 lg:row-start-1 lg:min-h-0">{sidePanel}</div>}
    </div>
  );
}
