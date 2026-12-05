import { test } from "node:test";
import assert from "node:assert/strict";
import { dateRangeLabel, groupIntoMoments, momentTime } from "./moments.ts";

// Capture times arrive from Lightroom as local wall-clock time and are stored as if UTC,
// so "14:10Z" means the photo was taken at 2:10 PM where it was shot.
const p = (id: string, capturedAt?: string) => ({ id, capturedAt });

test("no capture times: one moment with everything", () => {
  const m = groupIntoMoments([p("a"), p("b"), p("c")]);
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].items.map((x) => x.id), ["a", "b", "c"]);
  assert.equal(m[0].startsAt, null);
});

test("photos close together stay in one moment", () => {
  const m = groupIntoMoments([
    p("a", "2026-11-27T14:10:00Z"),
    p("b", "2026-11-27T14:30:00Z"),
    p("c", "2026-11-27T15:10:00Z"),
  ]);
  assert.equal(m.length, 1);
});

test("a gap longer than 45 minutes starts a new moment", () => {
  const m = groupIntoMoments([
    p("a", "2026-11-27T14:10:00Z"),
    p("b", "2026-11-27T14:20:00Z"),
    p("c", "2026-11-27T16:00:00Z"),
    p("d", "2026-11-27T16:05:00Z"),
  ]);
  assert.deepEqual(
    m.map((x) => x.items.map((i) => i.id)),
    [["a", "b"], ["c", "d"]],
  );
  assert.deepEqual(m.map((x) => x.index), [1, 2]);
  assert.equal(m[1].startsAt, "2026-11-27T16:00:00Z");
});

test("the gap is configurable", () => {
  const items = [p("a", "2026-11-27T14:00:00Z"), p("b", "2026-11-27T14:20:00Z")];
  assert.equal(groupIntoMoments(items, 10).length, 2);
  assert.equal(groupIntoMoments(items, 30).length, 1);
});

test("shooting across midnight stays one moment", () => {
  const m = groupIntoMoments([p("a", "2026-12-31T23:50:00Z"), p("b", "2027-01-01T00:10:00Z")]);
  assert.equal(m.length, 1);
});

test("photos without a capture time join the moment before them", () => {
  const m = groupIntoMoments([p("a", "2026-11-27T14:00:00Z"), p("b"), p("c", "2026-11-27T18:00:00Z")]);
  assert.deepEqual(
    m.map((x) => x.items.map((i) => i.id)),
    [["a", "b"], ["c"]],
  );
});

test("moment time shows the wall-clock time the photo was taken", () => {
  assert.equal(momentTime("2026-11-27T14:10:00Z"), "2:10 PM");
  assert.equal(momentTime("2026-11-27T00:05:00Z"), "12:05 AM");
  assert.equal(momentTime(null), "");
});

test("date range label for the cover", () => {
  assert.equal(dateRangeLabel([p("a", "2026-11-27T14:10:00Z"), p("b", "2026-11-27T20:00:00Z")]), "November 27, 2026");
  assert.equal(dateRangeLabel([p("a", "2026-11-27T14:10:00Z"), p("b", "2026-11-28T01:00:00Z")]), "November 27–28, 2026");
  assert.equal(dateRangeLabel([p("a", "2026-12-31T22:00:00Z"), p("b", "2027-01-01T01:00:00Z")]), "December 31, 2026 – January 1, 2027");
  assert.equal(dateRangeLabel([p("a"), p("b")]), "");
});
