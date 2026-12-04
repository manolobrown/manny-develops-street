"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Shown instead of a password-protected gallery until the right password is entered. */
export function PasswordGate({ slug, title }: { slug: string; title: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "wrong" | "error">("idle");

  return (
    <main className="flex min-h-dvh items-center justify-center px-pad">
      <form
        className="w-full max-w-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setState("checking");
          try {
            const res = await fetch(`/api/g/${slug}/unlock`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ password }),
            });
            if (res.ok) {
              router.refresh();
              return;
            }
            setState(res.status === 401 ? "wrong" : "error");
          } catch {
            setState("error");
          }
        }}
      >
        <p className="m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">Private gallery</p>
        <h1 className="mt-3 mb-8 text-[clamp(32px,5vw,48px)] font-medium leading-[1] tracking-[-0.03em]">{title}</h1>
        <label className="block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            autoComplete="current-password"
            required
            className="mt-2 block w-full border border-line bg-transparent px-3 py-2 font-sans text-base normal-case tracking-normal text-ink focus:border-ink focus:outline-none"
          />
        </label>
        {state === "wrong" && (
          <p role="alert" className="mt-2 text-sm text-accent">
            That password isn&apos;t right.
          </p>
        )}
        {state === "error" && (
          <p role="alert" className="mt-2 text-sm text-accent">
            Something went wrong. Please try again.
          </p>
        )}
        <button
          type="submit"
          disabled={state === "checking"}
          className="mt-5 border border-ink bg-ink px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-bg disabled:opacity-50"
        >
          {state === "checking" ? "Checking…" : "View gallery"}
        </button>
      </form>
    </main>
  );
}
