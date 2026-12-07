"use client";

import { useState } from "react";
import { btn, label } from "../ui";

/** Backup codes, shown once: copy, download or print them, then confirm they're saved. */
export function BackupCodes({ codes, onDone, doneLabel = "Done" }: { codes: string[]; onDone: () => void; doneLabel?: string }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const text = `mannydevelops.com admin backup codes\nEach works once. Keep them somewhere safe, like your password manager.\n\n${codes.join("\n")}\n`;

  return (
    <div>
      <div className="border-l-2 border-ink px-4 py-2 text-[14px] text-ink-2">
        These codes get you in if you lose your phone or passkey. Each works once. They won’t be shown again.
      </div>
      <ol className="m-0 mt-5 grid list-none grid-cols-2 gap-x-6 gap-y-2 border border-line-soft bg-bg-2 p-5 font-mono text-[15px] tracking-[0.06em]">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={btn("quiet")}
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => {});
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <a
          className={btn("quiet")}
          download="mannydevelops-admin-backup-codes.txt"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
        >
          Download
        </a>
        <button
          type="button"
          className={btn("quiet")}
          onClick={() => {
            const w = window.open("", "_blank", "noopener=no,width=480,height=640");
            if (!w) return;
            w.document.write(`<pre style="font:16px/1.8 ui-monospace,Menlo,monospace;padding:32px">${text.replace(/</g, "&lt;")}</pre>`);
            w.document.close();
            w.print();
          }}
        >
          Print
        </button>
      </div>
      <label className="mt-6 flex cursor-pointer items-center gap-2.5 text-[14px] text-ink-2">
        <input type="checkbox" className="size-4 accent-[var(--hp-fg)]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I’ve saved these codes somewhere safe
      </label>
      <button type="button" className={btn("primary", "mt-5")} disabled={!saved} onClick={onDone}>
        {doneLabel}
      </button>
      <p className={`m-0 mt-3 ${label} text-[10px] text-ink-3`}>{codes.length} codes</p>
    </div>
  );
}
