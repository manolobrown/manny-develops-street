import { test } from "node:test";
import assert from "node:assert/strict";
import { redactGalleryPath } from "./redact.ts";

test("gallery slugs and photo ids are removed from URLs", () => {
  assert.equal(redactGalleryPath("https://x.com/g/AbCdEfGhIjKlMnOp"), "https://x.com/g/[gallery]");
  assert.equal(redactGalleryPath("https://x.com/g/AbCdEfGhIjKlMnOp/gpAAAAAAAAAAAAAA?ref=1"), "https://x.com/g/[gallery]?ref=1");
  assert.equal(redactGalleryPath("https://x.com/g/AbCdEfGhIjKlMnOp#top"), "https://x.com/g/[gallery]#top");
});

test("other URLs are untouched", () => {
  assert.equal(redactGalleryPath("https://x.com/work/after-dark/adk-03"), "https://x.com/work/after-dark/adk-03");
  assert.equal(redactGalleryPath("https://x.com/guide"), "https://x.com/guide");
});
