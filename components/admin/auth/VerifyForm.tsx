"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { safeNext } from "@/lib/admin/auth-rules";
import { authClient } from "@/lib/auth-client";
import { btn, input, label } from "../ui";

type Method = "totp" | "otp" | "backup";

const COPY: Record<Method, { title: string; hint: string; field: string }> = {
  totp: { title: "Enter your code", hint: "The 6-digit code from your authenticator app.", field: "Code" },
  otp: { title: "Check your email", hint: "We sent a 6-digit code to your admin email. It works for 5 minutes.", field: "Code" },
  backup: { title: "Use a backup code", hint: "One of the codes you saved when you set up two-factor. Each works once.", field: "Backup code" },
};

/**
 * The second step of a password sign-in. The 6-digit field submits itself
 * when full; a backup code or an emailed code are one click away.
 */
export function VerifyForm({ next }: { next: string | null }) {
  const [method, setMethod] = useState<Method>("totp");
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const target = safeNext(next);

  const verify = async (value: string) => {
    if (pending) return;
    setPending(true);
    setError(null);
    const args = { code: value.trim(), trustDevice: trust };
    const { error } =
      method === "totp"
        ? await authClient.twoFactor.verifyTotp(args)
        : method === "otp"
          ? await authClient.twoFactor.verifyOtp(args)
          : await authClient.twoFactor.verifyBackupCode(args);
    if (!error) {
      window.location.href = target;
      return;
    }
    setPending(false);
    setCode("");
    field.current?.focus();
    if (error.status === 429) setError("Too many tries. Wait a minute, then try again.");
    else if (error.status === 401 && /session|cookie|expired/i.test(error.message ?? "")) {
      setError("This sign-in timed out. Start again with your password.");
    } else setError(error.message || "That code didn’t work. Check it and try again.");
  };

  const choose = async (m: Method) => {
    setMethod(m);
    setCode("");
    setError(null);
    setNotice(null);
    if (m === "otp") {
      const { error } = await authClient.twoFactor.sendOtp();
      if (error) setError(error.status === 429 ? "Codes were sent recently. Wait a few minutes." : error.message || "Couldn’t send the code.");
      else setNotice("Code sent.");
    }
    requestAnimationFrame(() => field.current?.focus());
  };

  const digits = method !== "backup";
  const copy = COPY[method];

  return (
    <div>
      <h1 className="m-0 font-serif text-[36px] leading-none font-normal">{copy.title}</h1>
      <p className="m-0 mt-4 text-[15px] text-ink-2">{copy.hint}</p>

      <form
        className="mt-8 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          verify(code);
        }}
      >
        <label className="block">
          <span className={`${label} text-ink-2`}>{copy.field}</span>
          <input
            ref={field}
            autoFocus
            required
            value={code}
            inputMode={digits ? "numeric" : "text"}
            autoComplete="one-time-code"
            pattern={digits ? "[0-9]{6}" : undefined}
            maxLength={digits ? 6 : 24}
            onChange={(e) => {
              const v = digits ? e.target.value.replace(/\D/g, "") : e.target.value;
              setCode(v);
              // A full 6-digit code submits itself.
              if (digits && v.length === 6) verify(v);
            }}
            className={`${input} mt-1.5 ${digits ? "text-center font-mono text-[24px] tracking-[0.5em]" : "font-mono"}`}
          />
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-ink-2">
          <input type="checkbox" className="size-4 accent-[var(--hp-fg)]" checked={trust} onChange={(e) => setTrust(e.target.checked)} />
          Trust this device for 30 days
        </label>

        {error && (
          <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px] text-ink">
            {error}
          </p>
        )}
        {notice && !error && <p className="m-0 text-[14px] text-ink-2">{notice}</p>}

        <button type="submit" className={btn("primary", "w-full py-3")} disabled={pending || !code}>
          {pending ? "Checking…" : "Verify"}
        </button>
      </form>

      <div className="mt-8 flex flex-col gap-2 text-[14px]">
        {method !== "totp" && (
          <button type="button" onClick={() => choose("totp")} className="text-left text-ink-3 underline-offset-4 hover:text-ink hover:underline">
            Use my authenticator app
          </button>
        )}
        {method !== "otp" && (
          <button type="button" onClick={() => choose("otp")} className="text-left text-ink-3 underline-offset-4 hover:text-ink hover:underline">
            {method === "totp" ? "Email me a code instead" : "Email me a code"}
          </button>
        )}
        {method !== "backup" && (
          <button type="button" onClick={() => choose("backup")} className="text-left text-ink-3 underline-offset-4 hover:text-ink hover:underline">
            Use a backup code
          </button>
        )}
        <Link href="/admin/login" className="mt-4 text-ink-3 underline-offset-4 hover:text-ink hover:underline">
          ← Start over
        </Link>
      </div>
    </div>
  );
}
