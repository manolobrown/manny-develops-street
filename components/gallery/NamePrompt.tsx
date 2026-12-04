"use client";

import { useEffect, useRef, useState } from "react";
import { useGallery } from "./GalleryState";

/**
 * "Add your name" — asked once after a first heart or comment, or opened from
 * the gallery header. Optional: dismissing keeps the visitor as "Someone".
 * Sits above the photo viewer (z-[100]).
 */
export function NamePrompt() {
  const { namePromptOpen, closeNamePrompt, saveName, visitorName } = useGallery();
  const [value, setValue] = useState(visitorName ?? "");
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (namePromptOpen) inputRef.current?.focus();
  }, [namePromptOpen]);

  if (!namePromptOpen) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="name-prompt-title"
      className="fixed inset-x-0 bottom-0 z-[120] flex justify-center p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeNamePrompt(true);
        }
      }}
    >
      <form
        className="w-full max-w-md border border-line bg-bg p-5 text-ink shadow-xl motion-safe:animate-[fade-in_var(--dur-base)_var(--ease-editorial)]"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(false);
          try {
            await saveName(value);
            closeNamePrompt(false);
          } catch {
            setError(true);
          } finally {
            setSaving(false);
          }
        }}
      >
        <p id="name-prompt-title" className="m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
          Add your name?
        </p>
        <p className="mt-2 mb-4 text-sm text-ink-2">
          So Manuel knows who picked which photos. Optional; it only applies in this gallery.
        </p>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={60}
            autoComplete="given-name"
            placeholder="Your name"
            aria-label="Your name"
            className="min-w-0 flex-1 border border-line bg-transparent px-3 py-2 text-sm focus:border-ink focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="border border-ink bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-bg disabled:opacity-50"
          >
            Save
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-xs text-accent">
            Couldn&apos;t save your name. Try again.
          </p>
        )}
        <button
          type="button"
          onClick={() => closeNamePrompt(true)}
          className="mt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3 hover:text-ink"
        >
          Not now
        </button>
      </form>
    </div>
  );
}
