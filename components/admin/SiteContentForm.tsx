"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/admin/(console)/galleries/actions";
import { LIMITS, type SiteContent } from "@/lib/site-content-defaults";
import { useUploads } from "./photos/useUploads";
import { btn, input, label } from "./ui";

type Field = {
  section: "about" | "contact" | "seo";
  key: string;
  title: string;
  hint?: string;
  rows?: number;
  type?: "email" | "url";
};

const SECTIONS: { id: Field["section"]; title: string; page: string; intro: string; fields: Field[] }[] = [
  {
    id: "about",
    title: "About page",
    page: "/about",
    intro: "Your statement and bio on /about.",
    fields: [
      { section: "about", key: "lede", title: "Intro line", hint: "The sentence beside your name at the top.", rows: 2 },
      { section: "about", key: "statementLead", title: "Statement, first line", hint: "Set large." },
      { section: "about", key: "statement", title: "Statement", rows: 4 },
      { section: "about", key: "bio", title: "Short bio", hint: "Written in the third person, for press.", rows: 4 },
      { section: "about", key: "headshotCaption", title: "Photo caption" },
    ],
  },
  {
    id: "contact",
    title: "Contact & social",
    page: "/contact",
    intro: "Shown on /contact and in the footer of every page. Messages from the contact form still go to the inbox set on the server.",
    fields: [
      { section: "contact", key: "email", title: "Email", hint: "Contact page and footer.", type: "email" },
      { section: "contact", key: "editorialEmail", title: "Editorial email", hint: "Contact page.", type: "email" },
      { section: "contact", key: "location", title: "Based in", hint: "“Based in …” on the contact page." },
      { section: "contact", key: "instagram", title: "Instagram link", hint: "Footer, and search engines’ link to you.", type: "url" },
    ],
  },
  {
    id: "seo",
    title: "Search & sharing",
    page: "/",
    intro: "What Google and link previews (iMessage, Slack, social) show for the site.",
    fields: [
      { section: "seo", key: "description", title: "Site description", hint: "Pages without their own description use this.", rows: 3 },
      { section: "seo", key: "aboutDescription", title: "About page description", rows: 2 },
    ],
  },
];

type Props = {
  content: SiteContent;
  defaults: SiteContent;
  updatedAt: string | null;
  actions: {
    save: (c: SiteContent) => Promise<ActionResult>;
    finalizeHeadshot: (blob: { url: string; pathname: string }) => Promise<ActionResult>;
    resetHeadshot: () => Promise<ActionResult>;
  };
};

const get = (c: SiteContent, f: Field) => (c[f.section] as Record<string, string>)[f.key];

/** The editable site copy, grouped by where it appears, with a sticky Save / Discard bar. */
export function SiteContentForm({ content: saved, defaults, updatedAt, actions }: Props) {
  const [values, setValues] = useState(saved);
  const [source, setSource] = useState(saved);
  // An empty field means "the original text", so compare what each field would show.
  const shown = (c: SiteContent, f: Field) => get(c, f).trim() || get(defaults, f);
  const textDirty = (v: SiteContent) => SECTIONS.some((s) => s.fields.some((f) => shown(v, f) !== shown(saved, f)));
  if (saved !== source) {
    // Fresh data: after a save, take it all; after a headshot upload, keep unsaved text.
    setSource(saved);
    setValues((v) => (textDirty(v) ? { ...v, about: { ...v.about, headshot: saved.about.headshot } } : saved));
  }
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const uploads = useUploads(actions.finalizeHeadshot);
  const uploading = uploads.busy;
  const uploadError = uploads.items.find((u) => u.status === "failed")?.error;

  const dirty = textDirty(values);
  const set = (f: Field, value: string) =>
    setValues((v) => ({ ...v, [f.section]: { ...(v[f.section] as Record<string, unknown>), [f.key]: value } }) as SiteContent);

  const act = (work: () => Promise<ActionResult>, done: string) =>
    start(async () => {
      const r = await work();
      setMessage(r.ok ? { text: done } : { text: r.error, error: true });
    });

  const headshot = values.about.headshot;
  const customHeadshot = headshot.src !== defaults.about.headshot.src;

  return (
    <div className="max-w-3xl pb-24">
      {updatedAt && (
        <p className={`m-0 mb-8 ${label} text-ink-3`}>
          Last saved {new Date(updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
        </p>
      )}

      {SECTIONS.map((section) => (
        <section key={section.id} className="mb-12 border-b border-line-hair pb-10">
          <div className="mb-1 flex items-baseline justify-between gap-4">
            <h2 className="m-0 text-[20px] font-medium">{section.title}</h2>
            <a href={section.page} target="_blank" rel="noreferrer" className={`${label} text-ink-3 hover:text-ink`}>
              View ↗
            </a>
          </div>
          <p className="m-0 mb-6 text-[14px] text-ink-3">{section.intro}</p>

          {section.id === "about" && (
            <div className="mb-6 flex items-end gap-5">
              <div className="relative size-32 shrink-0 overflow-hidden bg-bg-2">
                <Image
                  src={headshot.src}
                  alt="Your photo on the about page"
                  fill
                  sizes="128px"
                  placeholder={headshot.blurDataURL ? "blur" : "empty"}
                  blurDataURL={headshot.blurDataURL}
                  className={`object-cover ${uploading ? "opacity-40" : ""}`}
                />
              </div>
              <div className="flex flex-col gap-2">
                <span className={`${label} text-ink-2`}>Photo</span>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => {
                    if (e.target.files?.[0]) uploads.add([e.target.files[0]]);
                    e.target.value = "";
                  }}
                />
                <div className="flex gap-2">
                  <button type="button" className={btn("quiet")} disabled={uploading || pending} onClick={() => fileInput.current?.click()}>
                    {uploading ? "Uploading…" : "Replace photo"}
                  </button>
                  {customHeadshot && (
                    <button
                      type="button"
                      className={btn("ghost")}
                      disabled={uploading || pending}
                      onClick={() => act(actions.resetHeadshot, "Back to the original photo")}
                    >
                      Use original
                    </button>
                  )}
                </div>
                <span className="text-[12px] text-ink-3">Saved as soon as it uploads. Square crops look best.</span>
                {uploadError && <span className="text-[12px] text-accent">{uploadError}</span>}
              </div>
            </div>
          )}

          <div className="space-y-5">
            {section.fields.map((f) => {
              const id = `site-${f.section}-${f.key}`;
              const value = get(values, f);
              const original = get(defaults, f);
              const changed = shown(values, f) !== original;
              const max = LIMITS[f.key];
              return (
                <div key={id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <label htmlFor={id} className={`${label} text-ink-2`}>
                      {f.title}
                    </label>
                    <span className="flex items-baseline gap-3">
                      {changed && (
                        <button
                          type="button"
                          className={`${label} text-[10px] text-ink-3 underline hover:text-ink`}
                          title={original}
                          onClick={() => set(f, original)}
                        >
                          Reset to original
                        </button>
                      )}
                      {max && value.length > max * 0.8 && (
                        <span className={`${label} text-[10px] tabular-nums ${value.length > max ? "text-accent" : "text-ink-3"}`}>
                          {value.length}/{max}
                        </span>
                      )}
                    </span>
                  </div>
                  {f.rows ? (
                    <textarea
                      id={id}
                      rows={f.rows}
                      className={`${input} resize-y`}
                      value={value}
                      placeholder={original}
                      onChange={(e) => set(f, e.target.value)}
                    />
                  ) : (
                    <input
                      id={id}
                      type={f.type ?? "text"}
                      className={input}
                      value={value}
                      placeholder={original}
                      onChange={(e) => set(f, e.target.value)}
                    />
                  )}
                  {f.hint && <p className="m-0 mt-1 text-[12px] text-ink-3">{f.hint}</p>}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <p className="m-0 text-[13px] text-ink-3">Leave a field empty to go back to the original text.</p>

      {message && !dirty && (
        <p role="status" className={`m-0 mt-4 text-[14px] ${message.error ? "text-accent" : "text-ink-2"}`}>
          {message.text}
        </p>
      )}

      {dirty && (
        <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-line-soft bg-bg-2 md:left-56">
          <div className="flex items-center justify-end gap-3 px-5 py-3 md:px-10">
            <span className={`${label} mr-auto ${message?.error ? "text-accent" : "text-ink-2"}`}>
              {message?.error ? message.text : "Unsaved changes"}
            </span>
            <button
              type="button"
              className={btn("ghost")}
              onClick={() => {
                setValues(saved);
                setMessage(null);
              }}
              disabled={pending}
            >
              Discard
            </button>
            <button
              type="button"
              className={btn("primary")}
              disabled={pending}
              onClick={() => act(() => actions.save(values), "Saved. The site shows it now.")}
            >
              {pending ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
