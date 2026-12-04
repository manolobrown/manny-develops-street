"use client";

import { useGallery } from "./GalleryState";

/** Title, description, photo count and "viewing as" for a shared gallery. */
export function GalleryHeader({ title, description, count }: { title: string; description: string | null; count: number }) {
  const { visitorName, openNamePrompt, allowDownloads } = useGallery();
  return (
    <header className="px-pad pt-8 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft pb-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
        <span>
          <span className="text-ink">Manuel Peña</span>
          <span className="mx-2">·</span>Shared gallery
        </span>
        <button type="button" onClick={openNamePrompt} className="uppercase hover:text-ink">
          {visitorName ? (
            <>
              Viewing as <span className="text-ink normal-case">{visitorName}</span> · Change
            </>
          ) : (
            "Add your name"
          )}
        </button>
      </div>
      <h1 className="mt-10 mb-0 text-[clamp(44px,7vw,112px)] font-medium leading-[0.92] tracking-[-0.045em]">{title}</h1>
      {description && (
        <p className="mt-6 mb-0 max-w-[60ch] whitespace-pre-line text-[clamp(17px,1.6vw,20px)] leading-[1.45] text-ink-2">
          {description}
        </p>
      )}
      <p className="mt-6 mb-0 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
        {count} {count === 1 ? "photo" : "photos"} · Tap ♡ to favorite
        {allowDownloads ? " · Downloads on" : ""}
      </p>
    </header>
  );
}
