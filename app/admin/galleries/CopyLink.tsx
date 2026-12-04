"use client";

import { useState } from "react";

/** A gallery link with a copy button. */
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="Gallery link"
        className="min-w-0 flex-1 border border-current/30 bg-transparent px-2 py-1 font-mono text-[12px]"
      />
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url).catch(() => {});
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
        className="shrink-0 border border-current px-2 py-1 font-mono text-[11px] uppercase tracking-[0.08em] hover:opacity-70"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}
