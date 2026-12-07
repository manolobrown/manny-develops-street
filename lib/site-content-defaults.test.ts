import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONTENT, diffContent, mergeContent } from "./site-content-defaults.ts";

test("nothing stored: the defaults", () => {
  assert.deepEqual(mergeContent(null), DEFAULT_CONTENT);
  assert.deepEqual(mergeContent({}), DEFAULT_CONTENT);
});

test("a stored field replaces just that field", () => {
  const c = mergeContent({ about: { lede: "New lede" } });
  assert.equal(c.about.lede, "New lede");
  assert.equal(c.about.bio, DEFAULT_CONTENT.about.bio);
  assert.deepEqual(c.contact, DEFAULT_CONTENT.contact);
});

test("unknown sections and keys, wrong types and blanks are ignored", () => {
  const c = mergeContent({ hacks: { x: 1 }, about: { lede: 42, bio: "   ", nope: "x" }, contact: "junk" });
  assert.deepEqual(c, DEFAULT_CONTENT);
});

test("text is trimmed and capped", () => {
  const c = mergeContent({ seo: { description: `  ${"x".repeat(500)}  ` } });
  assert.equal(c.seo.description.length, 200);
});

test("a headshot must be a site image or our Blob store's site/ folder", () => {
  const blob = { src: "https://abc123.public.blob.vercel-storage.com/site/headshot-x.jpg", width: 10, height: 12 };
  assert.deepEqual(mergeContent({ about: { headshot: blob } }).about.headshot, blob);
  const evil = { src: "https://evil.example/x.jpg", width: 10, height: 12 };
  assert.deepEqual(mergeContent({ about: { headshot: evil } }).about.headshot, DEFAULT_CONTENT.about.headshot);
});

test("the defaults are never mutated", () => {
  const before = JSON.stringify(DEFAULT_CONTENT);
  mergeContent({ about: { lede: "changed" } });
  assert.equal(JSON.stringify(DEFAULT_CONTENT), before);
});

test("diffContent stores only what differs from the defaults", () => {
  const c = mergeContent({ about: { lede: "New" }, contact: { email: "me@example.com" } });
  assert.deepEqual(diffContent(c), { about: { lede: "New" }, contact: { email: "me@example.com" } });
  assert.deepEqual(diffContent(DEFAULT_CONTENT), {});
});
