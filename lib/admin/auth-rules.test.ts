import { test } from "node:test";
import assert from "node:assert/strict";
import { adminGate, mfaRequired, parseAllowlist, passkeyRpId, safeNext } from "./auth-rules.ts";

const allowlist = ["owner@example.com"];
const session = (over: Partial<{ email: string; twoFactorEnabled: boolean; authMethod: string | null }> = {}) => ({
  email: "owner@example.com",
  twoFactorEnabled: false,
  authMethod: "/sign-in/email",
  ...over,
});

test("no session → sign in", () => {
  assert.equal(adminGate({ session: null, allowlist, requireMfa: true }), "signin");
});

test("a valid session for another email is forbidden", () => {
  assert.equal(adminGate({ session: session({ email: "e2e@example.com" }), allowlist, requireMfa: false }), "forbidden");
});

test("email matching ignores case and spaces", () => {
  assert.equal(adminGate({ session: session({ email: " Owner@Example.com " }), allowlist, requireMfa: false }), "ok");
});

test("MFA off: a password session is enough", () => {
  assert.equal(adminGate({ session: session(), allowlist, requireMfa: false }), "ok");
});

test("MFA on: a password-only session must set up a second factor", () => {
  assert.equal(adminGate({ session: session(), allowlist, requireMfa: true }), "setup");
});

test("MFA on: passkey and 2FA-verified sessions pass", () => {
  for (const m of ["/passkey/verify-authentication", "/two-factor/verify-totp", "/two-factor/verify-otp", "/two-factor/verify-backup-code"]) {
    assert.equal(adminGate({ session: session({ authMethod: m }), allowlist, requireMfa: true }), "ok", m);
  }
});

test("MFA on: an account with two-factor on passes (sign-in demanded the code)", () => {
  assert.equal(adminGate({ session: session({ twoFactorEnabled: true }), allowlist, requireMfa: true }), "ok");
});

test("MFA on: an unknown or missing sign-in method doesn't count", () => {
  assert.equal(adminGate({ session: session({ authMethod: null }), allowlist, requireMfa: true }), "setup");
  assert.equal(adminGate({ session: session({ authMethod: "/change-password" }), allowlist, requireMfa: true }), "setup");
});

test("parseAllowlist", () => {
  assert.deepEqual(parseAllowlist(" A@x.com, b@y.com  c@z.com,,nope "), ["a@x.com", "b@y.com", "c@z.com"]);
  assert.deepEqual(parseAllowlist(undefined), []);
});

test("safeNext keeps admin paths and refuses everything else", () => {
  assert.equal(safeNext("/admin/galleries/abc?tab=settings"), "/admin/galleries/abc?tab=settings");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com/admin", "/work", "", null, undefined, "/admin/login?next=/x", "/admin\u0000x"]) {
    assert.equal(safeNext(bad as string), "/admin", String(bad));
  }
  assert.equal(safeNext("//admin.evil.com"), "/admin");
});

test("mfaRequired", () => {
  assert.equal(mfaRequired({ NODE_ENV: "production" }), true);
  assert.equal(mfaRequired({ NODE_ENV: "development" }), false);
  assert.equal(mfaRequired({ NODE_ENV: "development", ADMIN_REQUIRE_MFA: "1" }), true);
  assert.equal(mfaRequired({ NODE_ENV: "production", ADMIN_REQUIRE_MFA: "0" }), false);
});

test("passkeyRpId", () => {
  assert.equal(passkeyRpId("https://www.mannydevelops.com"), "mannydevelops.com");
  assert.equal(passkeyRpId("http://localhost:3000"), "localhost");
  assert.equal(passkeyRpId(undefined), undefined);
  assert.equal(passkeyRpId("not a url"), undefined);
});
