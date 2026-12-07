/*
 * Database naming for Better Auth, shared by lib/auth.ts and the script that
 * writes db/migrations/012_auth.sql, so the two can't drift apart. Every table
 * is prefixed auth_ to stay clear of the site's own tables. No server-only
 * imports: scripts load this too.
 */

export const AUTH_TABLES = {
  user: "auth_user",
  session: "auth_session",
  account: "auth_account",
  verification: "auth_verification",
  twoFactor: "auth_two_factor",
  passkey: "auth_passkey",
  rateLimit: "auth_rate_limit",
} as const;

/** Extra column on sessions: the endpoint that created it, so the admin can tell how it was signed in. */
export const SESSION_FIELDS = {
  authMethod: { type: "string", required: false, input: false },
} as const;

export const twoFactorSchema = { twoFactor: { modelName: AUTH_TABLES.twoFactor } };
export const passkeySchema = { passkey: { modelName: AUTH_TABLES.passkey } };
