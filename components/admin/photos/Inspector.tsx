"use client";

import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { Badge } from "../bits";
import { btn, input, label } from "../ui";
import type { ManagedPhoto, PhotoActions, PhotoField } from "./types";

type Props = {
  photo: ManagedPhoto;
  /** "07 of 134" */
  position: string;
  actions: PhotoActions;
  isCover: boolean;
  onClose: () => void;
  onStep: (delta: 1 | -1) => void;
  onDelete: () => void;
  onToast: (message: string) => void;
};

const FIELDS: { field: PhotoField; title: string; hint?: string; multiline?: boolean }[] = [
  { field: "alt", title: "Alt text", hint: "What’s in the photo, for screen readers and search.", multiline: true },
  { field: "caption", title: "Caption", multiline: true },
  { field: "place", title: "Place" },
  { field: "year", title: "Year" },
];

const valuesOf = (p: ManagedPhoto): Record<PhotoField, string> => ({
  alt: p.alt ?? "",
  caption: p.caption ?? "",
  place: p.place ?? "",
  year: p.year ?? "",
});

/**
 * The right-hand panel for one photo: a large preview, its fields, and
 * per-field "Revert to Lightroom". ⌘S saves, Esc closes, ←/→ step through
 * photos when no field has focus. Unsaved changes are never dropped silently.
 */
export function Inspector({ photo, position, actions, isCover, onClose, onStep, onDelete, onToast }: Props) {
  const [values, setValues] = useState(() => valuesOf(photo));
  const [shownFor, setShownFor] = useState(photo);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const panel = useRef<HTMLElement>(null);

  // A different photo (or fresh data after saving): start from its values.
  if (photo !== shownFor) {
    setShownFor(photo);
    setValues(valuesOf(photo));
    setError(null);
  }

  const original = valuesOf(photo);
  const dirty = FIELDS.some(({ field }) => values[field].trim() !== original[field].trim());
  const leave = (go: () => void) => {
    if (!dirty || window.confirm("Discard your unsaved changes?")) go();
  };

  const save = () => {
    if (!dirty || pending || photo.readOnly) return;
    const changes: Partial<Record<PhotoField, string | null>> = {};
    for (const { field } of FIELDS) if (values[field].trim() !== original[field].trim()) changes[field] = values[field];
    start(async () => {
      const result = await actions.save(photo.id, changes);
      if (result.ok) onToast("Saved");
      else setError(result.error);
    });
  };

  const revert = (field: PhotoField) =>
    start(async () => {
      const result = await actions.revert(photo.id, field);
      if (result.ok) onToast("Back to the Lightroom value");
      else setError(result.error);
    });

  // Keyboard: an effect event always sees the latest state, so the listener is bound once.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select");
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
    } else if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      leave(onClose);
    } else if (!typing && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      leave(() => onStep(delta));
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => panel.current?.focus(), []);

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label="Photo details"
      // Focused only so keyboard users start inside the panel; the panel itself needs no ring.
      style={{ outline: "none" }}
      className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line-soft bg-bg-2 outline-none sm:w-[420px] [animation:fade-in_var(--dur-fast)_var(--ease-editorial)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line-hair px-4 py-3">
        <span className={`${label} text-ink-2`}>{position}</span>
        <div className="flex items-center gap-1">
          <button type="button" className={btn("ghost", "px-2")} onClick={() => leave(() => onStep(-1))} aria-label="Previous photo">
            ←
          </button>
          <button type="button" className={btn("ghost", "px-2")} onClick={() => leave(() => onStep(1))} aria-label="Next photo">
            →
          </button>
          <button type="button" className={btn("ghost", "px-2")} onClick={() => leave(onClose)} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="relative flex h-[42vh] items-center justify-center bg-viewer p-3">
          <Image
            key={photo.id}
            src={photo.src}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            sizes="420px"
            placeholder="blur"
            blurDataURL={photo.blurDataURL}
            className="h-full w-auto max-w-full object-contain"
          />
          <span className="absolute top-3 left-3 flex gap-1">
            {isCover && <Badge tone="strong">Cover</Badge>}
            {photo.hidden && <Badge tone="strong">Hidden</Badge>}
          </span>
        </div>

        <form
          className="space-y-5 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {photo.readOnly && (
            <p className="m-0 border-l-2 border-ink px-3 py-1 text-[13px] text-ink-2">
              This frame lives in the codebase (content/series.ts), so it’s edited there.
            </p>
          )}
          {FIELDS.map(({ field, title, hint, multiline }) => {
            const edited = photo.edited.includes(field);
            const id = `insp-${field}`;
            return (
              <div key={field}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor={id} className={`${label} text-ink-2`}>
                    {title}
                  </label>
                  {edited && (
                    <span className="flex items-center gap-2">
                      <Badge>Edited</Badge>
                      <button
                        type="button"
                        className={`${label} text-[10px] text-ink-3 underline hover:text-ink`}
                        title={`Lightroom: ${photo.base?.[field] || "(empty)"}`}
                        onClick={() => revert(field)}
                        disabled={pending}
                      >
                        Revert to Lightroom
                      </button>
                    </span>
                  )}
                </div>
                {multiline ? (
                  <textarea
                    id={id}
                    rows={field === "alt" ? 3 : 2}
                    className={`${input} resize-y text-[14px]`}
                    value={values[field]}
                    disabled={photo.readOnly}
                    onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
                  />
                ) : (
                  <input
                    id={id}
                    className={`${input} text-[14px]`}
                    value={values[field]}
                    disabled={photo.readOnly}
                    inputMode={field === "year" ? "numeric" : undefined}
                    maxLength={field === "year" ? 4 : 200}
                    onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
                  />
                )}
                {hint && field === "alt" && !values.alt.trim() && (
                  <p className="m-0 mt-1 text-[12px] text-ink-3">{hint}</p>
                )}
              </div>
            );
          })}
          {error && (
            <p role="alert" className="m-0 text-[13px] text-accent">
              {error}
            </p>
          )}
          {!photo.readOnly && <p className={`m-0 ${label} text-[10px] text-ink-3`}>Edits here stay when Lightroom republishes.</p>}
        </form>
      </div>

      {!photo.readOnly && (
        <div className="flex items-center gap-2 border-t border-line-hair px-4 py-3">
          <button type="button" className={btn("primary")} onClick={save} disabled={!dirty || pending}>
            {pending ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className={btn("quiet")}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await actions.setHidden([photo.id], !photo.hidden);
                if (result.ok) onToast(photo.hidden ? "Shown on the site" : "Hidden from the site");
                else setError(result.error);
              })
            }
          >
            {photo.hidden ? "Show" : "Hide"}
          </button>
          <button type="button" className={btn("ghost", "ml-auto hover:text-accent")} onClick={onDelete} disabled={pending}>
            Delete
          </button>
        </div>
      )}
    </aside>
  );
}
