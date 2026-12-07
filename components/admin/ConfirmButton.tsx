"use client";

import { useRef } from "react";
import { btn } from "./ui";

type Props = {
  /** Text on the button that opens the dialog. */
  trigger: React.ReactNode;
  triggerClassName?: string;
  title: string;
  /** What will happen, in plain words. */
  body?: React.ReactNode;
  confirmLabel: string;
  /** The form's action (a server action or a URL); hidden inputs go in children. */
  action: string | ((formData: FormData) => void | Promise<void>);
  children?: React.ReactNode;
};

/**
 * A destructive action behind a native <dialog>: the trigger opens it, and
 * the confirm button submits the form. Esc or Cancel closes it.
 */
export function ConfirmButton({ trigger, triggerClassName, title, body, confirmLabel, action, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={triggerClassName ?? btn("quiet")} onClick={() => ref.current?.showModal()}>
        {trigger}
      </button>
      <dialog
        ref={ref}
        className="m-auto w-[min(440px,calc(100vw-32px))] border border-line-soft bg-bg-2 p-0 text-ink backdrop:bg-black/70"
        onClick={(e) => e.target === ref.current && ref.current.close()}
      >
        <form action={action} method={typeof action === "string" ? "post" : undefined} className="p-6">
          <h2 className="m-0 text-[18px] font-medium">{title}</h2>
          {body && <div className="mt-2 text-[14px] text-ink-2">{body}</div>}
          {children}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className={btn("ghost")} onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" className={btn("danger")}>
              {confirmLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
