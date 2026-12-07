"use client";

import { useEffect, useState } from "react";
import { Comments } from "@/components/photo/Comments";
import { ShareMenu } from "@/components/photo/ShareMenu";
import { Viewer, type ViewerPhoto } from "@/components/photo/Viewer";
import { useGallery } from "./GalleryState";
import { Heart } from "./Heart";

const btn =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-white/85 transition-colors hover:text-white";
const phoneBtn =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-white/85";

/**
 * The site's photo viewer, set up for a shared gallery:
 * - actions as an icon bar top-right (heart, download, comments, slideshow, link);
 *   on phones a large-target bar under the photo instead
 * - comments in a side panel that stays open while stepping (bottom sheet on phones)
 * - filmstrip limited to nearby photos, hidden on phones
 * - slideshow: 5s per photo, controls fade away, Space pauses, full screen
 * - double-tap / double-click favorites
 */
export function GalleryViewer({ title, photos, index }: { title: string; photos: ViewerPhoto[]; index: number }) {
  const { slug, allowDownloads, maybeAskName, favorites, toggleFavorite } = useGallery();
  const [burst, setBurst] = useState(0);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  // The photo on screen, kept in step with the viewer (for the comments panel).
  const [current, setCurrent] = useState(photos[index]);

  const togglePlay = () => {
    const next = !playing;
    setPlaying(next);
    if (next) {
      setCommentsOpen(false);
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  // Leaving full screen (Esc, or the browser's own control) pauses the slideshow.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setPlaying(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const download = (photo: ViewerPhoto, phone = false) =>
    allowDownloads && (
      <a href={`/api/g/${slug}/photos/${photo.id}/download`} download className={phone ? phoneBtn : btn}>
        <span aria-hidden className="text-[15px] leading-none">
          ↓
        </span>
        <span className={phone ? "" : "hidden lg:inline"}>Download</span>
      </a>
    );

  const commentsButton = (phone = false) => (
    <button
      type="button"
      aria-pressed={commentsOpen}
      onClick={() => setCommentsOpen((o) => !o)}
      className={`${phone ? phoneBtn : btn} ${commentsOpen ? "text-white underline underline-offset-4" : ""}`}
    >
      <span aria-hidden className="text-[15px] leading-none">
        ✎
      </span>
      <span className={phone ? "" : "hidden lg:inline"}>Comments</span>
    </button>
  );

  const slideshowButton = (phone = false) => (
    <button type="button" data-slideshow aria-pressed={playing} onClick={togglePlay} className={phone ? phoneBtn : btn}>
      <span aria-hidden className="text-[13px] leading-none">
        {playing ? "❚❚" : "▶"}
      </span>
      <span className={phone ? "" : "hidden lg:inline"}>{playing ? "Pause" : "Slideshow"}</span>
    </button>
  );

  return (
    <>
      <Viewer
        mode="page"
        basePath={`/g/${slug}`}
        title={title}
        photos={photos}
        index={index}
        share="copy"
        filmstripLabel="Photos in this gallery"
        filmstripWindow={30}
        filmstripHiddenOnPhones
        stripActions={false}
        onStep={setCurrent}
        autoplay={{ playing, onToggle: togglePlay }}
        topActions={(photo) => (
          <>
            <Heart photoId={photo.id} tone="viewer" />
            {download(photo)}
            {commentsButton()}
            {slideshowButton()}
            <span className={btn}>
              <ShareMenu
                key={photo.id}
                variant="copy"
                href={`/g/${slug}/${photo.id}`}
                imageSrc={photo.src}
                title={`${photo.label} · ${title}`}
                description={photo.alt}
                photoId={photo.id}
              />
            </span>
          </>
        )}
        bottomBar={(photo) => (
          <>
            <span className={phoneBtn}>
              <Heart photoId={photo.id} tone="viewer" />
            </span>
            {commentsButton(true)}
            {download(photo, true)}
            {slideshowButton(true)}
          </>
        )}
        sidePanelOpen={commentsOpen}
        sidePanel={
          <Comments
            mode="panel"
            open={commentsOpen}
            onOpenChange={setCommentsOpen}
            photoId={current.id}
            label={current.label}
            endpoint={`/api/g/${slug}/photos/${current.id}/comments`}
            moderated={false}
            onPosted={maybeAskName}
          />
        }
        onPhotoDoubleTap={async (photo) => {
          setBurst((n) => n + 1);
          // Double-tap only ever adds a favorite, like other photo apps; the heart button removes.
          if (!favorites[photo.id]?.mine) {
            await toggleFavorite(photo.id);
            maybeAskName();
          }
        }}
      />
      {burst > 0 && (
        <span
          key={burst}
          aria-hidden
          className="pointer-events-none fixed top-1/2 left-1/2 z-[110] -translate-x-1/2 -translate-y-1/2 text-[96px] leading-none text-accent motion-safe:animate-[heart-burst_700ms_var(--ease-editorial)_forwards] motion-reduce:hidden"
        >
          ♥
        </span>
      )}
    </>
  );
}
