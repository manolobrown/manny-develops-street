"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { safeNext } from "@/lib/admin/auth-rules";
import { authClient } from "@/lib/auth-client";
import { btn, input, label } from "../ui";

/** What to tell someone when sign-in fails, without saying which part was wrong. */
export function signInError(status: number | undefined, message?: string): string {
  if (status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (status === 401 || status === 403) return "That email and password don’t match an admin account.";
  return message || "Couldn’t sign in. Try again.";
}

/**
 * Email and password, or a passkey. Browsers that support it also offer the
 * passkey right in the email field's autofill. A password sign-in that needs
 * a second factor continues on /admin/login/verify (lib/auth-client.ts).
 */
export function LoginForm({ next }: { next: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const target = safeNext(next);

  // Passkey autofill: the browser offers saved passkeys in the email field.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof window === "undefined" || !window.PublicKeyCredential?.isConditionalMediationAvailable) return;
      if (!(await PublicKeyCredential.isConditionalMediationAvailable())) return;
      const result = await authClient.signIn.passkey({ autoFill: true });
      if (!cancelled && result?.data) window.location.href = target;
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [target]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    const { data, error } = await authClient.signIn.email({ email, password });
    if (error) {
      setError(signInError(error.status, error.message));
      setPending(false);
      return;
    }
    // twoFactorRedirect: the client plugin is already taking us to the verify page.
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) return;
    window.location.href = target;
  };

  const withPasskey = async () => {
    setError(null);
    const result = await authClient.signIn.passkey();
    if (result?.data) window.location.href = target;
    else if (result?.error && result.error.status !== 0) setError(result.error.message || "That passkey didn’t work. Try again or use your password.");
  };

  return (
    <div>
      <h1 className="m-0 font-serif text-[36px] leading-none font-normal">Sign in</h1>
      <p className={`m-0 mt-3 ${label} text-ink-3`}>mannydevelops.com admin</p>

      <form onSubmit={signIn} className="mt-10 space-y-5">
        <label className="block">
          <span className={`${label} text-ink-2`}>Email</span>
          <input
            type="email"
            required
            autoFocus
            autoComplete="username webauthn"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${input} mt-1.5`}
          />
        </label>
        <label className="block">
          <span className="flex items-baseline justify-between">
            <span className={`${label} text-ink-2`}>Password</span>
            <Link href="/admin/login/forgot" className="text-[12px] text-ink-3 underline-offset-4 hover:text-ink hover:underline">
              Forgot password?
            </Link>
          </span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${input} mt-1.5`}
          />
        </label>
        {error && (
          <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px] text-ink">
            {error}
          </p>
        )}
        <button type="submit" className={btn("primary", "w-full py-3")} disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-line-hair" />
        <span className={`${label} text-ink-3`}>or</span>
        <span className="h-px flex-1 bg-line-hair" />
      </div>
      <button type="button" onClick={withPasskey} className={btn("quiet", "w-full py-3")}>
        Sign in with a passkey
      </button>
    </div>
  );
}
