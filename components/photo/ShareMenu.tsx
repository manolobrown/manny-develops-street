"use client";

import { track } from "@vercel/analytics";
import { useEffect, useId, useRef, useState } from "react";
import { SITE } from "@/lib/site";

type Props = {
  /** Path of the frame, e.g. /work/after-dark/ad-03. */
  href: string;
  /** Image path or absolute URL, used by Pinterest. */
  imageSrc: string;
  /** e.g. "AD·03 · After Dark" */
  title: string;
  description: string;
  photoId: string;
  /** "copy": a single Copy link button, no social links or analytics (private galleries). */
  variant?: "full" | "copy";
};

type Method = "native" | "copy" | "pinterest" | "x" | "facebook" | "email";

const absolute = (path: string) =>
  /^https?:\/\//.test(path) ? path : `${SITE}${path}`;

/** Record a share. Vercel Analytics is cookieless; GA only exists once the visitor consented. */
function report(method: Method, photoId: string) {
  track("share", { method, photo: photoId });
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void })
    .gtag;
  gtag?.("event", "share", { method, content_type: "photo", item_id: photoId });
}

/**
 * Share control for the viewer. On touch devices with a system share sheet it
 * opens that; otherwise it shows a small menu of links plus copy-link.
 */
export function ShareMenu({
  href,
  imageSrc,
  title,
  description,
  photoId,
  variant = "full",
}: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const url = absolute(href);
  const enc = encodeURIComponent;
  const links: {
    method: Exclude<Method, "native" | "copy">;
    label: string;
    href: string;
  }[] = [
    {
      method: "pinterest",
      label: "Pinterest",
      href: `https://pinterest.com/pin/create/button/?url=${enc(url)}&media=${enc(absolute(imageSrc))}&description=${enc(`${title} — ${description}`)}`,
    },
    {
      method: "x",
      label: "X",
      href: `https://x.com/intent/post?url=${enc(url)}&text=${enc(title)}`,
    },
    {
      method: "facebook",
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`,
    },
    {
      method: "email",
      label: "Email",
      href: `mailto:?subject=${enc(title)}&body=${enc(`${description}\n\n${url}`)}`,
    },
  ];

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onShare = async () => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: description, url });
        report("native", photoId);
      } catch {
        // Dismissed, or blocked: nothing to do.
      }
      return;
    }
    setOpen((o) => !o);
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      report("copy", photoId);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: leave the menu open so another option can be used.
    }
  };

  if (variant === "copy") {
    return (
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard blocked: nothing else to offer.
          }
        }}
        className="inline-flex items-center gap-2 uppercase text-white hover:text-white/70"
      >
        <span aria-hidden>↗</span> <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </button>
    );
  }

  const item =
    "block w-full px-3 py-2 text-left normal-case hover:bg-white/10 focus-visible:bg-white/10 outline-none";

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(e) => {
        // Esc closes the menu only, not the whole viewer.
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={onShare}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="inline-flex items-center gap-2 text-white hover:text-white/70"
      >
        <span aria-hidden>↗</span> Share
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Share this frame"
          className="absolute bottom-full right-0 z-10 mb-2 min-w-40 border border-white/20 bg-viewer py-1 shadow-lg motion-safe:animate-[fade-in_var(--dur-base)_var(--ease-editorial)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={onCopy}
            className={item}
          >
            <span aria-live="polite">
              {copied ? "Link copied" : "Copy link"}
            </span>
          </button>
          {links.map((l) => (
            <a
              key={l.method}
              role="menuitem"
              href={l.href}
              target={l.method === "email" ? undefined : "_blank"}
              rel="noopener noreferrer"
              onClick={() => {
                report(l.method, photoId);
                setOpen(false);
              }}
              className={item}
            >
              {l.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
