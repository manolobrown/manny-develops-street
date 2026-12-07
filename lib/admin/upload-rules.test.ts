import { test } from "node:test";
import assert from "node:assert/strict";
import { exifCaptureTime, isStagingBlob } from "./upload-rules.ts";

const host = "https://abc123.public.blob.vercel-storage.com";

test("accepts a staging blob in our public store", () => {
  assert.ok(isStagingBlob(`${host}/admin-uploads/IMG_1-x7.jpg`, "admin-uploads/IMG_1-x7.jpg"));
});

test("rejects other hosts, folders and mismatched paths", () => {
  assert.ok(!isStagingBlob("https://evil.example/admin-uploads/a.jpg", "admin-uploads/a.jpg"));
  assert.ok(!isStagingBlob(`${host}/galleries/a.jpg`, "galleries/a.jpg"));
  assert.ok(!isStagingBlob(`${host}/admin-uploads/a.jpg`, "admin-uploads/b.jpg"));
  assert.ok(!isStagingBlob(`http://abc123.public.blob.vercel-storage.com/admin-uploads/a.jpg`, "admin-uploads/a.jpg"));
  assert.ok(!isStagingBlob("not a url", "admin-uploads/a.jpg"));
});

test("exifCaptureTime picks the earliest timestamp", () => {
  const exif = new TextEncoder().encode("xx2024:06:02 10:00:00\0yy2024:06:01 18:30:05\0");
  assert.equal(exifCaptureTime(exif), "2024-06-01T18:30:05");
});

test("exifCaptureTime: null when missing or zeroed", () => {
  assert.equal(exifCaptureTime(undefined), null);
  assert.equal(exifCaptureTime(new TextEncoder().encode("0000:00:00 00:00:00")), null);
});
