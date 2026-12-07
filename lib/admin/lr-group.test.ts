import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, describeGroup, groupEvents, type LrEvent } from "./lr-group.ts";

let id = 0;
const ev = (minutesAgo: number, over: Partial<LrEvent> = {}): LrEvent => ({
  id: ++id,
  at: new Date(Date.parse("2026-12-07T12:00:00Z") - minutesAgo * 60_000).toISOString(),
  action: "gallery-photo.publish",
  ok: true,
  status: 201,
  error: null,
  galleryId: "g1",
  galleryTitle: "Thanksgiving 2026",
  photoId: `gp${id}`,
  seriesSlug: null,
  ...over,
});

test("a publish run becomes one line", () => {
  const groups = groupEvents([ev(0), ev(1), ev(2)]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].count, 3);
  assert.equal(describeGroup(groups[0]), "Published 3 photos to “Thanksgiving 2026”");
});

test("different gallery, action or outcome starts a new line", () => {
  const groups = groupEvents([
    ev(0),
    ev(1, { galleryId: "g2", galleryTitle: "Jimmy" }),
    ev(2, { galleryId: "g2", galleryTitle: "Jimmy", action: "gallery.update", photoId: null }),
    ev(3, { galleryId: "g2", galleryTitle: "Jimmy", action: "gallery.update", photoId: null, ok: false, error: "boom" }),
  ]);
  assert.equal(groups.length, 4);
});

test("a long pause splits the same action into two runs", () => {
  const groups = groupEvents([ev(0), ev(5), ev(40), ev(45)]);
  assert.deepEqual(
    groups.map((g) => g.count),
    [2, 2],
  );
});

test("failures collect distinct messages", () => {
  const groups = groupEvents([
    ev(0, { ok: false, error: "Too large" }),
    ev(1, { ok: false, error: "Too large" }),
    ev(2, { ok: false, error: "Not a JPEG" }),
  ]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].errors, ["Too large", "Not a JPEG"]);
  assert.equal(describeGroup(groups[0]), "Couldn’t publish 3 photos to “Thanksgiving 2026”");
});

test("portfolio frames name the series; deleted galleries say so", () => {
  const [frame] = groupEvents([ev(0, { action: "photo.publish", galleryId: null, galleryTitle: null, seriesSlug: "after-dark" })]);
  assert.equal(describeGroup(frame, "After Dark"), "Published 1 photo to “After Dark”");
  const [gone] = groupEvents([ev(0, { action: "gallery.delete", galleryTitle: null, photoId: null })]);
  assert.equal(describeGroup(gone), "Deleted a gallery");
  const [orphan] = groupEvents([ev(0, { galleryTitle: null })]);
  assert.equal(describeGroup(orphan), "Published 1 photo to a gallery that’s since been deleted");
});

test("repeated settings updates count times, not photos", () => {
  const [g] = groupEvents([ev(0, { action: "gallery.update", photoId: null }), ev(1, { action: "gallery.update", photoId: null })]);
  assert.equal(describeGroup(g), "Updated the settings of “Thanksgiving 2026” (2 times)");
});

test("ago", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  assert.equal(ago("2026-12-07T11:59:30Z", now), "just now");
  assert.equal(ago("2026-12-07T11:48:00Z", now), "12 min ago");
  assert.equal(ago("2026-12-07T09:00:00Z", now), "3 h ago");
  assert.equal(ago("2026-12-06T10:00:00Z", now), "yesterday");
  assert.equal(ago("2026-12-04T10:00:00Z", now), "3 days ago");
});
