import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOverrides, clearOverride, PHOTO_FIELDS, readOverrides, setOverrides } from "./overrides.ts";

const base = { alt: "Lightroom alt", caption: "LR caption", place: null, year: "2024", src: "x.jpg" };
const fields = PHOTO_FIELDS as unknown as (keyof typeof base & string)[];

test("no overrides: the base values, nothing edited", () => {
  const { value, edited } = applyOverrides(base, {}, fields);
  assert.deepEqual(value, base);
  assert.deepEqual(edited, []);
});

test("an override wins and is reported as edited", () => {
  const { value, edited } = applyOverrides(base, { caption: "Admin caption" }, fields);
  assert.equal(value.caption, "Admin caption");
  assert.equal(value.alt, "Lightroom alt");
  assert.deepEqual(edited, ["caption"]);
});

test("an override can clear a value (null)", () => {
  const { value, edited } = applyOverrides(base, { caption: null }, fields);
  assert.equal(value.caption, null);
  assert.deepEqual(edited, ["caption"]);
});

test("keys outside the allowed fields are ignored", () => {
  const { value, edited } = applyOverrides(base, { src: "evil.jpg", junk: 1 }, fields);
  assert.equal(value.src, "x.jpg");
  assert.deepEqual(edited, []);
});

test("readOverrides tolerates strings, arrays and null", () => {
  assert.deepEqual(readOverrides('{"alt":"a"}'), { alt: "a" });
  assert.deepEqual(readOverrides("not json"), {});
  assert.deepEqual(readOverrides([1, 2]), {});
  assert.deepEqual(readOverrides(null), {});
});

test("setOverrides stores changed fields and drops ones equal to the base", () => {
  const next = setOverrides({ alt: "old admin alt" }, base, { alt: "Lightroom alt", caption: "New" }, PHOTO_FIELDS);
  assert.deepEqual(next, { caption: "New" });
});

test("setOverrides treats empty strings like null", () => {
  assert.deepEqual(setOverrides({}, base, { place: "" }, PHOTO_FIELDS), {});
  assert.deepEqual(setOverrides({}, base, { caption: "" }, PHOTO_FIELDS), { caption: null });
});

test("setOverrides ignores fields it may not set", () => {
  assert.deepEqual(setOverrides({}, base, { src: "evil.jpg" }, PHOTO_FIELDS), {});
});

test("clearOverride reverts one field and keeps the rest", () => {
  assert.deepEqual(clearOverride({ alt: "a", caption: "c" }, "alt"), { caption: "c" });
});

test("a Lightroom republish changes the base but not the edit", () => {
  const stored = setOverrides({}, base, { caption: "Admin caption" }, PHOTO_FIELDS);
  const republished = { ...base, caption: "Lightroom changed it" };
  assert.equal(applyOverrides(republished, stored, fields).value.caption, "Admin caption");
  assert.equal(applyOverrides(republished, clearOverride(stored, "caption"), fields).value.caption, "Lightroom changed it");
});
