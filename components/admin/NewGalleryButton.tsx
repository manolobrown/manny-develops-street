"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { createGallery } from "@/app/admin/(console)/galleries/actions";
import { btn, input, label } from "./ui";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={btn("primary")} disabled={pending}>
      {pending ? "Creating…" : "Create gallery"}
    </button>
  );
}

/** "New gallery": only a name. Creating it opens the empty gallery, ready for photos. */
export function NewGalleryButton() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={btn("primary")} onClick={() => ref.current?.showModal()}>
        + New gallery
      </button>
      <dialog
        ref={ref}
        className="m-auto w-[min(440px,calc(100vw-32px))] border border-line-soft bg-bg-2 p-0 text-ink backdrop:bg-black/70"
        onClick={(e) => e.target === ref.current && ref.current.close()}
      >
        <form action={createGallery} className="p-6">
          <h2 className="m-0 text-[18px] font-medium">New gallery</h2>
          <label className="mt-5 block">
            <span className={`${label} text-ink-2`}>Name</span>
            <input name="title" required maxLength={200} autoFocus placeholder="Thanksgiving 2026" className={`${input} mt-1.5`} />
          </label>
          <p className="m-0 mt-3 text-[13px] text-ink-3">
            You’ll add photos next. It’s private until you share its link. Galleries made here aren’t in Lightroom.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className={btn("ghost")} onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <Submit />
          </div>
        </form>
      </dialog>
    </>
  );
}
