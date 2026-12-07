"use client";

import Image from "next/image";
import { useCallback, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { Badge } from "../bits";
import { btn, label } from "../ui";
import { Inspector } from "./Inspector";
import type { ActionResult, ManagedPhoto, PhotoActions } from "./types";
import { useUploads } from "./useUploads";

type Props = {
  photos: ManagedPhoto[];
  actions: PhotoActions;
  /** Name of the gallery or series, for the drop overlay. */
  title: string;
  coverId?: string | null;
  /** Other galleries, for "Move to…". */
  moveTargets?: { id: string; title: string }[];
  /** ?photo= on first load: open that photo. */
  initialPhotoId?: string | null;
  /** What to say when there are no photos (and no upload). */
  emptyHint?: string;
};

type Toast = { message: string; tone?: "danger"; undo?: () => void };

const pad = (n: number) => String(n).padStart(2, "0");
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest("input, textarea, select, [contenteditable]");

/**
 * The photo-first workspace for one gallery or series: a justified grid you
 * can select from (click, ⌘-click, shift-click, ⌘A), reorder by dragging,
 * act on in bulk from the floating bar, open in the inspector, and drop new
 * photos onto.
 */
export function PhotoManager({ photos, actions, title, coverId, moveTargets = [], initialPhotoId, emptyHint }: Props) {
  // Local copy for optimistic changes; fresh server data replaces it.
  const [source, setSource] = useState(photos);
  const [items, setItems] = useState(photos);
  if (photos !== source) {
    setSource(photos);
    setItems(photos);
  }

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(initialPhotoId ?? null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const uploads = useUploads(actions.finalizeUpload);
  // A clean batch closes its own list; one with failures stays until closed.
  const uploadsDone = uploads.items.length > 0 && !uploads.busy && uploads.items.every((u) => u.status === "done");
  const clearUploads = useEffectEvent(() => uploads.clearFinished());
  useEffect(() => {
    if (!uploadsDone) return;
    const t = window.setTimeout(clearUploads, 2500);
    return () => window.clearTimeout(t);
  }, [uploadsDone]);

  const editable = items.filter((p) => !p.readOnly);
  const openIndex = openId ? items.findIndex((p) => p.id === openId) : -1;
  const open = openIndex >= 0 ? items[openIndex] : null;

  // Keep ?photo= in the address bar so a photo can be linked to or reloaded.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (openId) url.searchParams.set("photo", openId);
    else url.searchParams.delete("photo");
    window.history.replaceState(window.history.state, "", url);
    // Fresh server data (after a save) can reset the URL, so re-apply then too.
  }, [openId, photos]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.undo ? 7000 : 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const run = useCallback((work: () => Promise<ActionResult>, done?: string | Toast, rollback?: () => void) => {
    start(async () => {
      const result = await work();
      if (result.ok) {
        if (done) setToast(typeof done === "string" ? { message: done } : done);
      } else {
        rollback?.();
        setToast({ message: result.error, tone: "danger" });
      }
    });
  }, []);

  // ── Selection ─────────────────────────────────────────────────────────
  const toggle = (index: number, e: React.MouseEvent | React.KeyboardEvent) => {
    const id = items[index].id;
    if (items[index].readOnly) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (e.shiftKey && anchor !== null) {
        const [a, b] = anchor < index ? [anchor, index] : [index, anchor];
        for (let i = a; i <= b; i++) if (!items[i].readOnly) next.add(items[i].id);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setAnchor(index);
  };
  const clear = () => {
    setSelected(new Set());
    setAnchor(null);
  };
  const ids = [...selected];
  const selectedPhotos = items.filter((p) => selected.has(p.id));
  const allHidden = selectedPhotos.length > 0 && selectedPhotos.every((p) => p.hidden);

  // ── Bulk actions (optimistic, with undo where it can be undone) ────────
  const hide = (targets: string[], hidden: boolean) => {
    const before = items;
    setItems((all) => all.map((p) => (targets.includes(p.id) ? { ...p, hidden } : p)));
    clear();
    run(
      () => actions.setHidden(targets, hidden),
      {
        message: `${targets.length} ${targets.length === 1 ? "photo" : "photos"} ${hidden ? "hidden from" : "shown on"} the site`,
        undo: () => hide(targets, !hidden),
      },
      () => setItems(before),
    );
  };

  const move = (targets: string[], toId: string) => {
    const dest = moveTargets.find((g) => g.id === toId);
    if (!actions.move || !dest) return;
    const before = items;
    setItems((all) => all.filter((p) => !targets.includes(p.id)));
    clear();
    if (targets.includes(openId ?? "")) setOpenId(null);
    run(() => actions.move!(targets, toId), `Moved ${targets.length} to “${dest.title}”`, () => setItems(before));
  };

  const askDelete = (targets: string[]) => {
    setConfirmIds(targets);
    confirmDialog.current?.showModal();
  };
  const remove = () => {
    const targets = confirmIds ?? [];
    confirmDialog.current?.close();
    setConfirmIds(null);
    if (!targets.length) return;
    // The inspector moves on to the next photo instead of closing.
    if (openId && targets.includes(openId)) {
      const rest = items.filter((p) => !targets.includes(p.id));
      setOpenId(rest[Math.min(openIndex, rest.length - 1)]?.id ?? null);
    }
    const before = items;
    setItems((all) => all.filter((p) => !targets.includes(p.id)));
    clear();
    run(() => actions.remove(targets), `Deleted ${targets.length} ${targets.length === 1 ? "photo" : "photos"}`, () => setItems(before));
  };

  const makeCover = (id: string) => {
    if (!actions.makeCover) return;
    clear();
    run(() => actions.makeCover!(id), "Cover updated");
  };

  // ── Reorder by dragging ───────────────────────────────────────────────
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId || !actions.reorder) return;
    const from = items.findIndex((p) => p.id === dragId);
    const to = items.findIndex((p) => p.id === targetId);
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const before = items;
    setItems(next);
    setDragId(null);
    run(() => actions.reorder!(next.map((p) => p.id)), "Order saved", () => setItems(before));
  };

  // ── Keyboard ──────────────────────────────────────────────────────────
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (open || isTyping(e.target) || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") clear();
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setSelected(new Set(editable.map((p) => p.id)));
    } else if ((e.key === "Delete" || e.key === "Backspace") && ids.length) {
      e.preventDefault();
      askDelete(ids);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // ── Files dragged in from the desktop ─────────────────────────────────
  const canUpload = !!actions.finalizeUpload;
  const addFiles = useEffectEvent((files: FileList) => uploads.add(files));
  useEffect(() => {
    if (!canUpload) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setFileOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setFileOver(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setFileOver(false);
      if (e.dataTransfer?.files.length) addFiles(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [canUpload]);

  const hiddenCount = items.filter((p) => p.hidden).length;

  return (
    <div className={open ? "sm:mr-[420px]" : ""}>
      {/* Toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className={`m-0 ${label} text-ink-3`}>
          {items.length} {items.length === 1 ? "photo" : "photos"}
          {hiddenCount > 0 && ` · ${hiddenCount} hidden`}
          {editable.length > 0 && " · click to edit · ⌘-click or shift-click to select"}
          {actions.reorder && editable.length > 1 && " · drag to reorder"}
        </p>
        {canUpload && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/tiff"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) uploads.add(e.target.files);
                e.target.value = "";
              }}
            />
            <button type="button" className={btn("primary")} onClick={() => fileInput.current?.click()}>
              + Add photos
            </button>
          </>
        )}
      </div>

      {items.length === 0 ? (
        canUpload ? (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 border border-dashed border-line-soft px-6 py-24 text-center hover:border-ink"
          >
            <span className="text-[18px] text-ink">Drag photos here</span>
            <span className="text-[14px] text-ink-3">or click to choose files · JPEG, PNG, WebP or TIFF</span>
          </button>
        ) : (
          <p className="m-0 border border-dashed border-line-soft px-6 py-14 text-center text-ink-3">{emptyHint ?? "No photos yet."}</p>
        )
      ) : (
        <ul className="justified m-0 list-none p-0 [--gap:8px] [--row:200px]">
          {items.map((p, i) => {
            const isSelected = selected.has(p.id);
            const isOpen = p.id === openId;
            const selecting = selected.size > 0;
            return (
              <li
                key={p.id}
                style={{ "--ar": p.width / p.height } as React.CSSProperties}
                className={`group ${dragId === p.id ? "opacity-30" : ""}`}
                draggable={!!actions.reorder && !p.readOnly}
                onDragStart={(e) => {
                  setDragId(p.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => {
                  if (dragId) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  dropOn(p.id);
                }}
              >
                <button
                  type="button"
                  className={`block w-full cursor-pointer outline-offset-2 ${
                    isOpen ? "outline-2 outline-ink" : isSelected ? "outline-2 outline-ink/70" : ""
                  }`}
                  aria-label={`Photo ${p.label ?? pad(i + 1)}${p.alt ? `: ${p.alt}` : ""}`}
                  aria-pressed={selecting ? isSelected : undefined}
                  onClick={(e) => {
                    if (selecting || e.metaKey || e.ctrlKey || e.shiftKey) toggle(i, e);
                    else setOpenId(p.id);
                  }}
                >
                  <Image
                    src={p.src}
                    alt=""
                    width={p.width}
                    height={p.height}
                    sizes="(min-width: 1024px) 22vw, 45vw"
                    placeholder="blur"
                    blurDataURL={p.blurDataURL}
                    draggable={false}
                    className={`h-auto w-full bg-bg-2 transition-opacity ${p.hidden ? "opacity-35" : ""} ${isSelected ? "opacity-80" : ""}`}
                  />
                </button>

                {/* Checkbox: on hover, and always while selecting */}
                {!p.readOnly && (
                  <button
                    type="button"
                    aria-label={isSelected ? "Deselect" : "Select"}
                    onClick={(e) => toggle(i, e)}
                    className={`absolute top-2 left-2 grid size-6 place-items-center border text-[13px] leading-none transition-opacity ${
                      isSelected ? "border-ink bg-ink text-bg" : "border-white/80 bg-black/40 text-transparent"
                    } ${selecting || isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"}`}
                  >
                    ✓
                  </button>
                )}

                <span className="pointer-events-none absolute top-2 right-2 flex gap-1">
                  {p.id === coverId && <Badge tone="strong">Cover</Badge>}
                  {p.hidden && <Badge tone="strong">Hidden</Badge>}
                  {p.readOnly && <Badge tone="strong">In repo</Badge>}
                  {!p.readOnly && !p.alt.trim() && <Badge tone="danger">No alt</Badge>}
                </span>
                <span className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent px-2 pt-6 pb-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className={`${label} text-[10px] text-white`}>{p.label ?? pad(i + 1)}</span>
                  {p.favorites !== undefined && <span className={`${label} text-[10px] text-white`}>♥ {p.favorites}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {/* Floating bulk-action bar */}
      {selected.size > 0 && (
        <div
          role="toolbar"
          aria-label="Selected photos"
          className={`fixed bottom-6 left-1/2 z-30 flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center gap-1 border border-line-soft bg-bg-2 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.5)] [animation:rise-in_var(--dur-fast)_var(--ease-editorial)] ${
            open ? "sm:left-[calc(50%-210px)]" : ""
          }`}
        >
          <span className={`${label} px-3 text-ink`}>{selected.size} selected</span>
          <span className="h-5 w-px bg-line-soft" />
          {actions.makeCover && selected.size === 1 && (
            <button type="button" className={btn("ghost")} onClick={() => makeCover(ids[0])} disabled={pending}>
              Make cover
            </button>
          )}
          {actions.move && moveTargets.length > 0 && (
            <select
              aria-label="Move to gallery"
              className={`${btn("ghost")} max-w-44 cursor-pointer appearance-none bg-transparent`}
              value=""
              onChange={(e) => e.target.value && move(ids, e.target.value)}
              disabled={pending}
            >
              <option value="">Move to…</option>
              {moveTargets.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          )}
          <button type="button" className={btn("ghost")} onClick={() => hide(ids, !allHidden)} disabled={pending}>
            {allHidden ? "Show" : "Hide"}
          </button>
          <button type="button" className={btn("ghost", "hover:text-accent")} onClick={() => askDelete(ids)} disabled={pending}>
            Delete
          </button>
          <span className="h-5 w-px bg-line-soft" />
          <button type="button" className={btn("ghost", "px-2")} onClick={clear} aria-label="Clear selection">
            ✕
          </button>
        </div>
      )}

      {open && (
        <Inspector
          photo={open}
          position={`${open.label ?? pad(openIndex + 1)} · ${openIndex + 1} of ${items.length}`}
          actions={actions}
          isCover={open.id === coverId}
          onClose={() => setOpenId(null)}
          onStep={(d) => setOpenId(items[(openIndex + d + items.length) % items.length].id)}
          onDelete={() => askDelete([open.id])}
          onToast={(message) => setToast({ message })}
        />
      )}

      {/* Delete confirmation */}
      <dialog
        ref={confirmDialog}
        className="m-auto w-[min(440px,calc(100vw-32px))] border border-line-soft bg-bg-2 p-6 text-ink backdrop:bg-black/70"
        onClose={() => setConfirmIds(null)}
      >
        <h2 className="m-0 text-[18px] font-medium">
          Delete {confirmIds?.length === 1 ? "this photo" : `${confirmIds?.length ?? 0} photos`}?
        </h2>
        <p className="mt-2 mb-0 text-[14px] text-ink-2">
          {confirmIds?.length === 1 ? "It’s" : "They’re"} removed from the site with {confirmIds?.length === 1 ? "its" : "their"}{" "}
          favorites and comments. This can’t be undone. If {confirmIds?.length === 1 ? "it’s" : "they’re"} still in a Lightroom published
          collection, Lightroom will publish {confirmIds?.length === 1 ? "it" : "them"} again. To keep a photo but take it off the site, use
          Hide instead.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={btn("ghost")} onClick={() => confirmDialog.current?.close()}>
            Cancel
          </button>
          <button type="button" className={btn("danger")} onClick={remove} autoFocus>
            Delete
          </button>
        </div>
      </dialog>

      {/* Drop overlay */}
      {fileOver && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/75 p-8">
          <div className="border-2 border-dashed border-ink px-16 py-14 text-center">
            <p className="m-0 font-serif text-[32px]">Drop to add photos</p>
            <p className={`m-0 mt-2 ${label} text-ink-2`}>to {title}</p>
          </div>
        </div>
      )}

      {/* Upload queue */}
      {uploads.items.length > 0 && (
        <div className="fixed bottom-6 left-6 z-30 w-[min(340px,calc(100vw-48px))] border border-line-soft bg-bg-2 shadow-[0_12px_40px_rgba(0,0,0,0.5)] md:left-[calc(14rem+24px)]">
          <div className="flex items-center justify-between border-b border-line-hair px-3 py-2">
            <span className={`${label} text-ink`}>
              {uploads.busy
                ? `Uploading ${uploads.items.filter((u) => u.status === "done").length} of ${uploads.items.length}`
                : "Uploads finished"}
            </span>
            {!uploads.busy && (
              <button type="button" className={btn("ghost", "px-1 py-0")} onClick={uploads.clearFinished}>
                Close
              </button>
            )}
          </div>
          <ul className="m-0 max-h-60 list-none overflow-y-auto p-0">
            {uploads.items.map((u) => (
              <li key={u.key} className="border-b border-line-hair px-3 py-2 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="min-w-0 truncate">{u.name}</span>
                  <span className={`${label} shrink-0 text-[10px] ${u.status === "failed" ? "text-accent" : "text-ink-3"}`}>
                    {u.status === "uploading"
                      ? `${u.percent}%`
                      : u.status === "processing"
                        ? "Processing"
                        : u.status === "done"
                          ? "Added"
                          : u.status === "failed"
                            ? "Failed"
                            : "Waiting"}
                  </span>
                </div>
                {u.status === "failed" && u.error && <p className="m-0 mt-0.5 text-[12px] text-ink-3">{u.error}</p>}
                {(u.status === "uploading" || u.status === "processing") && (
                  <div className="mt-1.5 h-0.5 bg-line-soft">
                    <div
                      className={`h-full bg-ink transition-[width] ${u.status === "processing" ? "animate-pulse" : ""}`}
                      style={{ width: `${u.percent}%` }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 border px-4 py-2.5 text-[14px] shadow-[0_12px_40px_rgba(0,0,0,0.5)] [animation:rise-in_var(--dur-fast)_var(--ease-editorial)] ${
            selected.size ? "bottom-24" : "bottom-6"
          } ${toast.tone === "danger" ? "border-accent bg-bg-2 text-ink" : "border-line-soft bg-dark text-dark-fg"}`}
        >
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className={`${label} underline`}
              onClick={() => {
                const undo = toast.undo!;
                setToast(null);
                undo();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
