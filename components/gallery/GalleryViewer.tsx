"use client";

import { useState } from "react";
import { Viewer, type ViewerPhoto } from "@/components/photo/Viewer";
import { useGallery } from "./GalleryState";
import { Heart } from "./Heart";

/** The site's photo viewer, set up for a shared gallery: heart, optional download, copy-link share, live comments. */
export function GalleryViewer({ title, photos, index }: { title: string; photos: ViewerPhoto[]; index: number }) {
  const { slug, allowDownloads, maybeAskName, favorites, toggleFavorite } = useGallery();
  // Brief heart over the photo after a double-tap favorite.
  const [burst, setBurst] = useState(0);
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
      onPhotoDoubleTap={async (photo) => {
        setBurst((n) => n + 1);
        // Double-tap only ever adds a favorite, like other photo apps; the heart button removes.
        if (!favorites[photo.id]?.mine) {
          await toggleFavorite(photo.id);
          maybeAskName();
        }
      }}
      comments={{
        endpoint: (id) => `/api/g/${slug}/photos/${id}/comments`,
        moderated: false,
        onPosted: maybeAskName,
      }}
      extraControls={(photo) => (
        <>
          <Heart photoId={photo.id} tone="viewer" />
          {allowDownloads && (
            <a
              href={`/api/g/${slug}/photos/${photo.id}/download`}
              download
              className="inline-flex items-center gap-2 normal-case text-white hover:text-white/70"
            >
              <span aria-hidden>↓</span> Download
            </a>
          )}
        </>
      )}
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
