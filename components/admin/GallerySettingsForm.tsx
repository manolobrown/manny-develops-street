"use client";

import { useRef, useState, useTransition } from "react";
import type { ActionResult, GallerySettings } from "@/app/admin/(console)/galleries/actions";
import type { GalleryField } from "@/lib/admin/overrides";
import { Badge } from "./bits";
import { btn, input, label } from "./ui";

type Props = {
  values: GallerySettings;
  /** Lightroom's values, for "Revert to Lightroom". */
  base: { title: string; description: string | null; allowDownloads: boolean; showNames: boolean };
  edited: GalleryField[];
  hasPassword: boolean;
  actions: {
    save: (s: GallerySettings) => Promise<ActionResult>;
    revert: (field: GalleryField) => Promise<ActionResult>;
    setPassword: (password: string | null) => Promise<ActionResult>;
    newLink: () => Promise<ActionResult>;
  };
};

/**
 * Gallery settings. Changes collect in the form and a sticky bar offers
 * Save / Discard; the password and the link act at once, behind a confirm,
 * because they lock visitors out.
 */
export function GallerySettingsForm({ values: saved, base, edited, hasPassword, actions }: Props) {
  const [values, setValues] = useState(saved);
  const [source, setSource] = useState(saved);
  if (saved !== source) {
    setSource(saved);
    setValues(saved);
  }
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [password, setPassword] = useState("");
  const [pending, start] = useTransition();
  const linkDialog = useRef<HTMLDialogElement>(null);

  const dirty = (Object.keys(values) as (keyof GallerySettings)[]).some((k) => values[k] !== saved[k]);
  const act = (work: () => Promise<ActionResult>, done: string) =>
    start(async () => {
      const r = await work();
      setMessage(r.ok ? { text: done } : { text: r.error, error: true });
    });

  // A render helper, not a component: it reads this form's state.
  const editedTag = (field: GalleryField, lr: string) =>
    edited.includes(field) ? (
      <span className="flex items-center gap-2">
        <Badge>Edited</Badge>
        <button
          type="button"
          className={`${label} text-[10px] text-ink-3 underline hover:text-ink`}
          title={`Lightroom: ${lr || "(empty)"}`}
          onClick={() => act(() => actions.revert(field), "Back to the Lightroom setting")}
        >
          Revert to Lightroom
        </button>
      </span>
    ) : null;

  const section = "border-b border-line-hair pb-8";
  const heading = `m-0 mb-4 ${label} font-normal text-ink-2`;

  return (
    <div className="max-w-2xl space-y-8 pb-20">
      <section className={section}>
        <h2 className={heading}>Details</h2>
        <div className="space-y-5">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="g-title" className={`${label} text-ink-2`}>
                Title
              </label>
              {editedTag("title", base.title)}
            </div>
            <input
              id="g-title"
              className={input}
              value={values.title}
              maxLength={200}
              onChange={(e) => setValues({ ...values, title: e.target.value })}
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="g-desc" className={`${label} text-ink-2`}>
                Description
              </label>
              {editedTag("description", base.description ?? "")}
            </div>
            <textarea
              id="g-desc"
              rows={3}
              className={`${input} resize-y`}
              value={values.description}
              maxLength={2000}
              placeholder="Shown under the title on the shared gallery"
              onChange={(e) => setValues({ ...values, description: e.target.value })}
            />
          </div>
        </div>
      </section>

      <section className={section}>
        <h2 className={heading}>What visitors can do</h2>
        <div className="space-y-4">
          {(
            [
              ["allowDownloads", "Download photos", "Single photos and a zip of the whole gallery or their favorites."],
              ["showNames", "See who favorited", "Visitors see each other’s names on favorites. Off: only counts."],
            ] as const
          ).map(([key, title, hint]) => (
            <label key={key} className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-[var(--hp-fg)]"
                checked={values[key]}
                onChange={(e) => setValues({ ...values, [key]: e.target.checked })}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[15px]">{title}</span>
                  {editedTag(key, base[key] ? "on" : "off")}
                </span>
                <span className="block text-[13px] text-ink-3">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className={section}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className={`${heading} mb-0`}>Password</h2>
          {edited.includes("password") && (
            <span className="flex items-center gap-2">
              <Badge>Set here</Badge>
              <button
                type="button"
                className={`${label} text-[10px] text-ink-3 underline hover:text-ink`}
                onClick={() => act(() => actions.revert("password"), "Lightroom’s password applies from its next publish")}
              >
                Let Lightroom manage it
              </button>
            </span>
          )}
        </div>
        <p className="m-0 mb-3 text-[14px] text-ink-2">
          {hasPassword ? "Visitors need a password to open this gallery." : "Anyone with the link can open this gallery."} Changing it
          signs everyone out.
        </p>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!password.trim()) return;
            act(() => actions.setPassword(password), hasPassword ? "Password changed" : "Password set");
            setPassword("");
          }}
        >
          <input
            type="text"
            autoComplete="off"
            className={`${input} max-w-xs`}
            placeholder={hasPassword ? "New password" : "Choose a password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-label="Gallery password"
          />
          <button className={btn("quiet")} disabled={pending || !password.trim()}>
            {hasPassword ? "Change" : "Set password"}
          </button>
          {hasPassword && (
            <button
              type="button"
              className={btn("ghost")}
              disabled={pending}
              onClick={() => act(() => actions.setPassword(null), "Password removed")}
            >
              Remove password
            </button>
          )}
        </form>
      </section>

      <section className={section}>
        <h2 className={heading}>Link</h2>
        <p className="m-0 mb-3 text-[14px] text-ink-2">
          If the link was shared with someone it shouldn’t have been, make a new one. The old link stops working; visitors keep their
          favorites once they open the new one.
        </p>
        <button type="button" className={btn("quiet")} onClick={() => linkDialog.current?.showModal()}>
          Make a new link…
        </button>
        <dialog
          ref={linkDialog}
          className="m-auto w-[min(440px,calc(100vw-32px))] border border-line-soft bg-bg-2 p-6 text-ink backdrop:bg-black/70"
        >
          <h2 className="m-0 text-[18px] font-medium">Make a new link?</h2>
          <p className="mt-2 mb-0 text-[14px] text-ink-2">
            The current link stops working right away. You’ll need to send the new one to everyone who should see the gallery.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className={btn("ghost")} onClick={() => linkDialog.current?.close()}>
              Cancel
            </button>
            <button
              type="button"
              className={btn("danger")}
              onClick={() => {
                linkDialog.current?.close();
                act(actions.newLink, "New link ready. Copy it from the top of the page.");
              }}
            >
              Make new link
            </button>
          </div>
        </dialog>
      </section>

      {message && (
        <p role="status" className={`m-0 text-[14px] ${message.error ? "text-accent" : "text-ink-2"}`}>
          {message.text}
        </p>
      )}

      {dirty && (
        <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-line-soft bg-bg-2 md:left-56">
          <div className="flex items-center justify-end gap-3 px-5 py-3 md:px-10">
            <span className={`${label} mr-auto text-ink-2`}>Unsaved changes</span>
            <button type="button" className={btn("ghost")} onClick={() => setValues(saved)} disabled={pending}>
              Discard
            </button>
            <button
              type="button"
              className={btn("primary")}
              disabled={pending || !values.title.trim()}
              onClick={() => act(() => actions.save(values), "Settings saved")}
            >
              {pending ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
