"use client";

import { Viewer, type ViewerPhoto } from "@/components/photo/Viewer";
import { useGallery } from "./GalleryState";
import { Heart } from "./Heart";

/** The site's photo viewer, set up for a shared gallery: heart, optional download, copy-link share, live comments. */
export function GalleryViewer({ title, photos, index }: { title: string; photos: ViewerPhoto[]; index: number }) {
  const { slug, allowDownloads, maybeAskName } = useGallery();
  return (
    <Viewer
      mode="page"
      basePath={`/g/${slug}`}
      title={title}
      photos={photos}
      index={index}
      share="copy"
      filmstripLabel="Photos in this gallery"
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
  );
}
