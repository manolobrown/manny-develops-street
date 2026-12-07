"use client";

import { useEffect, useId, useRef, useState } from "react";

type PublicComment = { id: string; name: string; body: string; createdAt: string; source: "web" | "lightroom" | "gallery" };

type Props = {
  photoId: string;
  label: string;
  /** Defaults to the portfolio's /api/photos/<id>/comments. */
  endpoint?: string;
  /**
   * true (portfolio): name + optional email, held for approval.
   * false (shared galleries): just the comment; it shows straight away under
   * the visitor's gallery name.
   */
  moderated?: boolean;
  /** Called after a comment is posted (galleries use it to ask for a name). */
  onPosted?: () => void;
  /**
   * Controlled open state, for a panel that stays open while stepping between
   * photos (galleries). Without it the component manages its own state.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * "panel": render only the panel (the caller has its own toggle). It's a
   * bottom sheet on phones and fills its container from lg up (a side column).
   * "toggle" (default): toggle button plus an overlay panel (portfolio).
   */
  mode?: "toggle" | "panel";
};

type Load = { state: "loading" } | { state: "ready"; url: string; comments: PublicComment[] } | { state: "error"; url: string };
type Send = { state: "idle" } | { state: "sending" } | { state: "sent" } | { state: "error"; message: string };

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/**
 * "Comments (n)" toggle for the viewer, plus the panel it opens: approved
 * comments for this frame and a form. New comments are held for approval.
 * Keyed by frame in the viewer, so stepping resets it and loads the new frame.
 */
export function Comments({
  photoId,
  label,
  endpoint,
  moderated = true,
  onPosted,
  open: openProp,
  onOpenChange,
  mode = "toggle",
}: Props) {
  const url = endpoint ?? `/api/photos/${encodeURIComponent(photoId)}/comments`;
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOpenState(next));
  const [loaded, setLoad] = useState<Load>({ state: "loading" });
  // Comments for another photo (we just stepped) count as still loading.
  const load: Load = loaded.state !== "loading" && loaded.url !== url ? { state: "loading" } : loaded;
  const [send, setSend] = useState<Send>({ state: "idle" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const headingId = useId();

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { comments: PublicComment[] }) => setLoad({ state: "ready", url, comments: d.comments }))
      .catch(() => {
        if (!ctrl.signal.aborted) setLoad({ state: "error", url });
      });
    return () => ctrl.abort();
  }, [url]);

  // Move focus into the panel when it opens.
  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const count = load.state === "ready" ? load.comments.length : null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setSend({ state: "sending" });
    setFieldErrors({});
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        form.reset();
        if (!moderated) {
          // Shown straight away: add it to the list and keep the form open.
          const posted = (await res.json().catch(() => ({}))) as { comment?: PublicComment };
          if (posted.comment) {
            const c = posted.comment;
            setLoad((l) => (l.state === "ready" && l.url === url ? { ...l, comments: [...l.comments, c] } : l));
          }
          setSend({ state: "idle" });
        } else {
          setSend({ state: "sent" });
        }
        onPosted?.();
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (res.status === 400 && body.issues) {
        setFieldErrors(body.issues);
        setSend({ state: "idle" });
      } else if (res.status === 429) {
        setSend({ state: "error", message: "That's a lot of comments in a short time. Try again in a few minutes." });
      } else {
        setSend({ state: "error", message: "Something went wrong. Please try again." });
      }
    } catch {
      setSend({ state: "error", message: "Couldn't reach the site. Check your connection and try again." });
    }
  }

  const input =
    "mt-1 block w-full border border-white/25 bg-transparent px-3 py-2 font-sans text-sm normal-case tracking-normal text-white placeholder:text-white/35 focus:border-white focus:outline-none";
  const labelCls = "block font-mono text-[11px] uppercase tracking-[0.08em] text-white/60";
  const err = (k: string) =>
    fieldErrors[k]?.[0] && <span className="mt-1 block text-xs normal-case tracking-normal text-accent">{fieldErrors[k]?.[0]}</span>;

  const panelClass =
    mode === "panel"
      ? "fixed inset-x-0 bottom-0 z-20 flex max-h-[70dvh] flex-col border-t border-white/20 bg-viewer text-left normal-case tracking-normal text-white lg:static lg:z-auto lg:h-full lg:max-h-none lg:border-t-0 lg:border-l motion-safe:animate-[fade-in_var(--dur-base)_var(--ease-editorial)]"
      : "fixed inset-x-0 bottom-0 z-20 flex max-h-[85dvh] flex-col border-t border-white/20 bg-viewer text-left normal-case tracking-normal text-white sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[400px] sm:border-l sm:border-t-0 motion-safe:animate-[fade-in_var(--dur-base)_var(--ease-editorial)]";

  return (
    <>
      {mode === "toggle" && (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={open ? `${headingId}-panel` : undefined}
        className="inline-flex items-center gap-2 text-white hover:text-white/70"
      >
        Comments{count ? ` (${count})` : ""}
      </button>
      )}

      {open && (
        <aside
          ref={panelRef}
          id={`${headingId}-panel`}
          aria-labelledby={headingId}
          className={panelClass}
          // Keep the viewer's shortcuts and swipe from acting while the panel is in use.
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <header className="flex items-center justify-between border-b border-white/15 px-5 py-4">
            <h2 id={headingId} className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
              Comments · {label}
            </h2>
            <button
              type="button"
              onClick={close}
              data-autofocus
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-white hover:text-white/70"
            >
              <span aria-hidden>✕</span> Close
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            {load.state === "loading" && <p className="text-sm text-white/50">Loading…</p>}
            {load.state === "error" && <p className="text-sm text-white/50">Comments couldn&apos;t be loaded.</p>}
            {load.state === "ready" && load.comments.length === 0 && (
              <p className="text-sm text-white/50">No comments yet. Be the first.</p>
            )}
            {load.state === "ready" && load.comments.length > 0 && (
              <ol className="m-0 list-none space-y-5 p-0">
                {load.comments.map((c) => (
                  <li key={c.id}>
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/60">
                      <span className="text-white">{c.name}</span>
                      {c.source === "lightroom" && " · Photographer"} ·{" "}
                      <time dateTime={c.createdAt}>{dateFmt.format(new Date(c.createdAt))}</time>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-white/90">{c.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="border-t border-white/15 px-5 py-5">
            {send.state === "sent" ? (
              <div role="status">
                <p className="text-sm">Thanks, your comment will appear once it&apos;s approved.</p>
                <button
                  type="button"
                  onClick={() => setSend({ state: "idle" })}
                  className="mt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-white/70 hover:text-white"
                >
                  Write another
                </button>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate className="space-y-3">
                <label className={labelCls}>
                  Comment
                  <textarea name="body" required minLength={2} maxLength={2000} rows={3} className={`${input} resize-y`} />
                  {err("body")}
                </label>
                {moderated && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className={labelCls}>
                      Name
                      <input name="name" required maxLength={60} autoComplete="name" className={input} />
                      {err("name")}
                    </label>
                    <label className={labelCls}>
                      Email <span className="normal-case tracking-normal text-white/40">(optional)</span>
                      <input name="email" type="email" maxLength={320} autoComplete="email" className={input} />
                      {err("email")}
                    </label>
                  </div>
                )}
                {/* Honeypot: hidden from people and screen readers. */}
                <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
                  <label>
                    Website
                    <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>
                <p className="text-xs text-white/45">
                  {moderated
                    ? "Comments are approved before they appear. Your email is never shown."
                    : "Your comment shows right away to everyone with this link."}
                </p>
                {send.state === "error" && (
                  <p role="alert" className="text-xs text-accent">
                    {send.message}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={send.state === "sending"}
                  className="border border-white px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-white transition-colors hover:bg-white hover:text-black disabled:opacity-50"
                >
                  {send.state === "sending" ? "Sending…" : "Post comment"}
                </button>
              </form>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
