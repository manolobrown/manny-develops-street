/*
 * Who may use the admin, as pure functions (unit-tested in auth-rules.test.ts).
 * lib/admin/auth.ts applies them to the real session.
 */

/** The Better Auth endpoints that create a session after proving a second factor (or a passkey). */
export const STRONG_SIGN_IN_PATHS = [
  "/passkey/verify-authentication",
  "/two-factor/verify-totp",
  "/two-factor/verify-otp",
  "/two-factor/verify-backup-code",
] as const;

export type GateInput = {
  /** null: no valid session. */
  session: { email: string; twoFactorEnabled: boolean; authMethod: string | null } | null;
  allowlist: string[];
  requireMfa: boolean;
};

export type Gate = "ok" | "signin" | "forbidden" | "setup";

/**
 * - no session → sign in
 * - not an admin email → forbidden (a session alone never opens the admin)
 * - second factor required and this session didn't prove one → setup
 *
 * A session proved a second factor if it came from a passkey or a 2FA
 * verification, or if the account has two-factor on (Better Auth then
 * demands the code, or a trusted device, at every password sign-in).
 * Having a passkey on file isn't enough by itself: a password-only sign-in
 * to such an account must still be stopped.
 */
export function adminGate({ session, allowlist, requireMfa }: GateInput): Gate {
  if (!session) return "signin";
  if (!allowlist.includes(session.email.trim().toLowerCase())) return "forbidden";
  if (!requireMfa) return "ok";
  const strong =
    session.twoFactorEnabled ||
    (session.authMethod !== null && (STRONG_SIGN_IN_PATHS as readonly string[]).includes(session.authMethod));
  return strong ? "ok" : "setup";
}

/** "a@x.com, B@x.com" → ["a@x.com", "b@x.com"] */
export function parseAllowlist(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[,\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));
}

/**
 * Where to go after signing in: only a path inside the admin, so ?next= can
 * never send anyone to another site (//evil.com, /\evil.com, https://…).
 */
export function safeNext(next: string | null | undefined, fallback = "/admin"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/admin")) return fallback;
  if (next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f]/.test(next)) return fallback;
  if (next.startsWith("/admin/login")) return fallback;
  return next;
}

/** Required everywhere except local development, unless ADMIN_REQUIRE_MFA says otherwise. */
export function mfaRequired(env: { ADMIN_REQUIRE_MFA?: string; NODE_ENV?: string }): boolean {
  if (env.ADMIN_REQUIRE_MFA === "1") return true;
  if (env.ADMIN_REQUIRE_MFA === "0") return env.NODE_ENV !== "production";
  return env.NODE_ENV === "production";
}

/** The passkey relying-party ID: the site's registrable domain, so apex and www share passkeys. */
export function passkeyRpId(baseUrl: string | undefined): string | undefined {
  if (!baseUrl) return undefined;
  try {
    return new URL(baseUrl).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}
