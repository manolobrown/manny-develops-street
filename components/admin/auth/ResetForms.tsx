"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { btn, input, label } from "../ui";

const back = (
  <Link href="/admin/login" className="mt-8 inline-block text-[14px] text-ink-3 underline-offset-4 hover:text-ink hover:underline">
    ← Back to sign in
  </Link>
);

/**
 * "Forgot password": always the same reply, whether or not the email is an
 * admin account, so the form can't be used to find out which emails exist.
 */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "pending" | "sent" | "limited">("idle");

  if (state === "sent") {
    return (
      <div>
        <h1 className="m-0 font-serif text-[36px] leading-none font-normal">Check your email</h1>
        <p className="mt-4 text-[15px] text-ink-2">
          If <strong className="text-ink">{email}</strong> is the admin email, a link to choose a new password is on its way. It works once, for
          30 minutes.
        </p>
        {back}
      </div>
    );
  }

  return (
    <div>
      <h1 className="m-0 font-serif text-[36px] leading-none font-normal">Forgot password</h1>
      <p className="mt-4 text-[15px] text-ink-2">Enter your admin email and we’ll send a link to choose a new password.</p>
      <form
        className="mt-8 space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setState("pending");
          const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/admin/login/reset" });
          setState(error?.status === 429 ? "limited" : "sent");
        }}
      >
        <label className="block">
          <span className={`${label} text-ink-2`}>Email</span>
          <input type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1.5`} />
        </label>
        {state === "limited" && (
          <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px]">
            Too many requests. Try again in an hour.
          </p>
        )}
        <button type="submit" className={btn("primary", "w-full py-3")} disabled={state === "pending"}>
          {state === "pending" ? "Sending…" : "Send reset link"}
        </button>
      </form>
      {back}
    </div>
  );
}

/** The page the emailed link opens: choose a new password. Every session ends. */
export function ResetForm({ token, invalid }: { token: string | null; invalid: boolean }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");

  if (invalid || !token) {
    return (
      <div>
        <h1 className="m-0 font-serif text-[36px] leading-none font-normal">Link expired</h1>
        <p className="mt-4 text-[15px] text-ink-2">Reset links work once, for 30 minutes. Ask for a new one.</p>
        <Link href="/admin/login/forgot" className={btn("primary", "mt-8 w-full py-3")}>
          Send a new link
        </Link>
      </div>
    );
  }

  if (state === "done") {
    return (
      <div>
        <h1 className="m-0 font-serif text-[36px] leading-none font-normal">Password changed</h1>
        <p className="mt-4 text-[15px] text-ink-2">
          Every session was signed out. Sign in with your new password; you’ll still need your second factor.
        </p>
        <Link href="/admin/login" className={btn("primary", "mt-8 w-full py-3")}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="m-0 font-serif text-[36px] leading-none font-normal">New password</h1>
      <p className="mt-4 text-[15px] text-ink-2">At least 12 characters. A long passphrase is easiest to remember.</p>
      <form
        className="mt-8 space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (password !== confirm) return setError("The two passwords don’t match.");
          setState("pending");
          setError(null);
          const { error } = await authClient.resetPassword({ newPassword: password, token });
          if (error) {
            setState("idle");
            setError(error.message || "Couldn’t change the password. Ask for a new link.");
          } else setState("done");
        }}
      >
        <label className="block">
          <span className={`${label} text-ink-2`}>New password</span>
          <input type="password" required minLength={12} maxLength={128} autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} mt-1.5`} />
        </label>
        <label className="block">
          <span className={`${label} text-ink-2`}>Type it again</span>
          <input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={`${input} mt-1.5`} />
        </label>
        {error && (
          <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px]">
            {error}
          </p>
        )}
        <button type="submit" className={btn("primary", "w-full py-3")} disabled={state === "pending"}>
          {state === "pending" ? "Saving…" : "Change password"}
        </button>
      </form>
    </div>
  );
}
