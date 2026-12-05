/*
 * Pure helpers for shared galleries: random slugs and IDs, password hashing,
 * and signed cookie values. No Next.js or database imports, so this file
 * runs under `node --test` directly (lib/galleries/tokens.test.ts).
 */
import { createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Uniform random base62 string (rejection sampling avoids modulo bias). */
export function randomToken(length: number): string {
  let out = "";
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 248) out += BASE62[byte % 62];
      if (out.length === length) break;
    }
  }
  return out;
}

/** The secret part of a gallery URL: /g/<slug>. 16 base62 chars ≈ 95 bits. */
export const newGallerySlug = () => randomToken(16);

/** Gallery photo IDs start with "gp", so they never match portfolio IDs like "adk-10". */
export const newGalleryPhotoId = () => `gp${randomToken(14)}`;

// ── Passwords ───────────────────────────────────────────────────────────

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, SCRYPT);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, SCRYPT);
  return timingSafeEqual(actual, expected);
}

/** Same check without blocking the event loop (scrypt is deliberately slow). */
export function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return Promise.resolve(false);
  const expected = Buffer.from(hashB64, "base64");
  return new Promise((resolve) => {
    scrypt(password, Buffer.from(saltB64, "base64"), expected.length, SCRYPT, (err, actual) => {
      resolve(!err && timingSafeEqual(actual, expected));
    });
  });
}

// ── Signed values ───────────────────────────────────────────────────────

const mac = (secret: string, payload: string) => createHmac("sha256", secret).update(payload).digest("base64url");

/** `payload.signature`. The payload must not contain dots it needs back intact at the end. */
export function sign(secret: string, payload: string): string {
  return `${payload}.${mac(secret, payload)}`;
}

export function unsign(secret: string, value: string): string | null {
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(mac(secret, payload));
  return given.length === expected.length && timingSafeEqual(given, expected) ? payload : null;
}

// ── Gallery cookies ─────────────────────────────────────────────────────

export const ACCESS_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * Proof that this browser entered the gallery's password. Bound to the
 * gallery's access_version, so changing or removing the password ends it.
 */
export function accessCookie(secret: string, galleryId: string, version: number, nowSec: number): string {
  return sign(secret, `a:${galleryId}:${version}:${nowSec + ACCESS_TTL_SECONDS}`);
}

export function checkAccess(
  secret: string,
  value: string | undefined,
  galleryId: string,
  version: number,
  nowSec: number,
): boolean {
  if (!value) return false;
  const payload = unsign(secret, value);
  if (!payload) return false;
  const [kind, id, v, expires] = payload.split(":");
  return kind === "a" && id === galleryId && Number(v) === version && Number(expires) > nowSec;
}

/** Which visitor this browser is, within one gallery. */
export function visitorCookie(secret: string, galleryId: string, visitorId: string): string {
  return sign(secret, `v:${galleryId}:${visitorId}`);
}

export function readVisitor(secret: string, value: string | undefined, galleryId: string): string | null {
  if (!value) return null;
  const payload = unsign(secret, value);
  if (!payload) return null;
  const [kind, id, visitorId] = payload.split(":");
  return kind === "v" && id === galleryId && visitorId ? visitorId : null;
}

// ── Downloads ───────────────────────────────────────────────────────────

/** "Smith Family — June" → "smith-family-june" ("" when nothing usable is left). */
function titleSlug(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * "Smith Family — June", 3 → "smith-family-june-03.jpg". Numbers are padded to
 * the gallery's size (at least 2 digits) so files sort in order: 007 … 260.
 */
export function downloadName(title: string, position: number, total = 0): string {
  const width = Math.max(2, String(total).length);
  return `${titleSlug(title) || "photo"}-${String(position).padStart(width, "0")}.jpg`;
}

/** "Smith Family — June" → "smith-family-june.zip"; with a suffix → "smith-family-june-favorites.zip". */
export function zipName(title: string, suffix?: string): string {
  return `${[titleSlug(title) || "photos", suffix].filter(Boolean).join("-")}.zip`;
}
