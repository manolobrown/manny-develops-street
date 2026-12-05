"use client";

import { useCallback, useState } from "react";
import { useGallery } from "./GalleryState";

/**
 * In the Favorites view: send this visitor's picks to Manny by email. Needs a
 * name so he knows whose picks they are; without one it opens the name prompt
 * and sends as soon as a name is saved.
 */
export function SendPicks({ count }: { count: number }) {
  const { slug, visitorName, openNamePrompt } = useGallery();
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" | "error"; message?: string }>({ kind: "idle" });
  const deliver = useCallback(async () => {
    setState({ kind: "sending" });
    try {
      const res = await fetch(`/api/g/${slug}/picks`, { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { count?: number; message?: string };
      if (res.ok) {
        const n = body.count ?? count;
        setState({ kind: "sent", message: n === 1 ? "Sent. Manuel has your pick." : `Sent. Manuel has your ${n} picks.` });
      } else {
        setState({ kind: "error", message: body.message ?? "Couldn't send. Please try again." });
      }
    } catch {
      setState({ kind: "error", message: "Couldn't reach the site. Check your connection." });
    }
  }, [slug, count]);

  const send = () => {
    if (visitorName) return void deliver();
    setState({ kind: "idle", message: "Add your name, so Manuel knows whose picks these are." });
    // Sends as soon as the name is saved.
    openNamePrompt(() => void deliver());
  };

  return (
    <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 border border-line-soft px-4 py-4">
      <p className="m-0 mr-auto text-sm text-ink-2">
        {count} {count === 1 ? "favorite" : "favorites"}. When you&apos;re happy with your picks, send them to Manuel.
      </p>
      <span aria-live="polite" className={`text-sm ${state.kind === "error" ? "text-accent" : "text-ink-2"}`}>
        {state.message}
      </span>
      <button
        type="button"
        onClick={send}
        disabled={state.kind === "sending"}
        className="border border-ink bg-ink px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-bg disabled:opacity-50"
      >
        {state.kind === "sending" ? "Sending…" : state.kind === "sent" ? "Send again" : "Send my picks to Manuel"}
      </button>
    </div>
  );
}
