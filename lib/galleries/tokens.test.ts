import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accessCookie,
  checkAccess,
  downloadName,
  hashPassword,
  newGalleryPhotoId,
  newGallerySlug,
  readVisitor,
  sign,
  unsign,
  verifyPassword,
  visitorCookie,
} from "./tokens.ts";

const S = "test-secret";
const NOW = 1_800_000_000;
const DAY = 24 * 60 * 60;

test("gallery slugs are 16 base62 characters and unique", () => {
  const slugs = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const s = newGallerySlug();
    assert.match(s, /^[A-Za-z0-9]{16}$/);
    slugs.add(s);
  }
  assert.equal(slugs.size, 1000);
});

test("gallery photo ids never look like portfolio frame ids", () => {
  for (let i = 0; i < 200; i++) {
    const id = newGalleryPhotoId();
    assert.match(id, /^gp[A-Za-z0-9]{14}$/);
    assert.doesNotMatch(id, /^[a-z]+-\d+$/);
  }
});

test("passwords verify only with the right password", () => {
  const stored = hashPassword("pw");
  assert.ok(stored.startsWith("scrypt$"));
  assert.equal(verifyPassword("pw", stored), true);
  assert.equal(verifyPassword("nope", stored), false);
  assert.equal(verifyPassword("pw", "garbage"), false);
});

test("signed values round-trip and reject tampering", () => {
  const v = sign(S, "x");
  assert.equal(unsign(S, v), "x");
  assert.equal(unsign(S, v.slice(0, -1) + (v.endsWith("A") ? "B" : "A")), null);
  assert.equal(unsign("other-secret", v), null);
  assert.equal(unsign(S, "no-dot"), null);
});

test("access cookie is bound to gallery, access version and 30 days", () => {
  const c = accessCookie(S, "gal-1", 1, NOW);
  assert.equal(checkAccess(S, c, "gal-1", 1, NOW + DAY), true);
  assert.equal(checkAccess(S, c, "gal-1", 2, NOW + DAY), false, "password changed");
  assert.equal(checkAccess(S, c, "gal-2", 1, NOW + DAY), false, "other gallery");
  assert.equal(checkAccess(S, c, "gal-1", 1, NOW + 31 * DAY), false, "expired");
  assert.equal(checkAccess(S, undefined, "gal-1", 1, NOW), false);
});

test("visitor cookie only reads back for its own gallery", () => {
  const c = visitorCookie(S, "gal-A", "vis-1");
  assert.equal(readVisitor(S, c, "gal-A"), "vis-1");
  assert.equal(readVisitor(S, c, "gal-B"), null);
  assert.equal(readVisitor(S, undefined, "gal-A"), null);
});

test("download names are slugged title plus two-digit position", () => {
  assert.equal(downloadName("Smith Family — June", 3), "smith-family-june-03.jpg");
  assert.equal(downloadName("Ñoño & Co.", 12), "nono-co-12.jpg");
  assert.equal(downloadName("!!!", 1), "photo-01.jpg");
});

test("async password check matches the sync one", async () => {
  const { verifyPasswordAsync } = await import("./tokens.ts");
  const stored = hashPassword("pw");
  assert.equal(await verifyPasswordAsync("pw", stored), true);
  assert.equal(await verifyPasswordAsync("nope", stored), false);
  assert.equal(await verifyPasswordAsync("pw", "garbage"), false);
});

test("zip names are the slugged gallery title", async () => {
  const { zipName } = await import("./tokens.ts");
  assert.equal(zipName("E2E Zip Family"), "e2e-zip-family.zip");
  assert.equal(zipName("Smith Family — June", "favorites"), "smith-family-june-favorites.zip");
  assert.equal(zipName("!!!"), "photos.zip");
});

test("download numbers are padded to the gallery size, so files sort in order", async () => {
  const { downloadName } = await import("./tokens.ts");
  assert.equal(downloadName("Thanksgiving 2026", 7, 260), "thanksgiving-2026-007.jpg");
  assert.equal(downloadName("Thanksgiving 2026", 260, 260), "thanksgiving-2026-260.jpg");
  assert.equal(downloadName("Small", 3, 9), "small-03.jpg");
});
