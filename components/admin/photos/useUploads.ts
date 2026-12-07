"use client";

import { upload } from "@vercel/blob/client";
import { useRef, useState } from "react";
import { ACCEPTED_TYPES, STAGING_PREFIX } from "@/lib/admin/upload-rules";
import type { ActionResult } from "./types";

export type UploadItem = {
  key: string;
  name: string;
  size: number;
  status: "queued" | "uploading" | "processing" | "done" | "failed";
  percent: number;
  error?: string;
};

const PARALLEL = 3;

/** Blob pathnames: keep it to safe characters; Blob adds a random suffix. */
const safeName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-80) || "photo.jpg";

/**
 * The upload queue: each file goes from the browser straight to Blob (staging),
 * then `finalize` (a server action) resizes it and files it. Three at a time.
 */
export function useUploads(
  finalize:
    | ((blob: { url: string; pathname: string }) => Promise<ActionResult>)
    | undefined,
) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const queue = useRef<{ key: string; file: File }[]>([]);
  const running = useRef(0);

  const patch = (key: string, p: Partial<UploadItem>) => {
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...p } : i)));
  };

  // Plain functions: the React Compiler memoizes them, and pump calls itself.
  function pump() {
    if (!finalize) return;
    while (running.current < PARALLEL && queue.current.length) {
      const next = queue.current.shift()!;
      running.current++;
      (async () => {
        const { key, file } = next;
        try {
          patch(key, { status: "uploading" });
          const blob = await upload(
            `${STAGING_PREFIX}/${safeName(file.name)}`,
            file,
            {
              access: "public",
              handleUploadUrl: "/admin/upload",
              contentType: file.type,
              multipart: file.size > 8 * 1024 * 1024,
              onUploadProgress: ({ percentage }) =>
                patch(key, { percent: Math.round(percentage) }),
            },
          );
          patch(key, { status: "processing", percent: 100 });
          const result = await finalize({
            url: blob.url,
            pathname: blob.pathname,
          });
          patch(
            key,
            result.ok
              ? { status: "done" }
              : { status: "failed", error: result.error },
          );
        } catch (err) {
          patch(key, {
            status: "failed",
            error: err instanceof Error ? err.message : "Upload failed",
          });
        } finally {
          running.current--;
          pump();
        }
      })();
    }
  }

  const add = (files: FileList | File[]) => {
    const list = [...files];
    const accepted = list.filter((f) => ACCEPTED_TYPES.includes(f.type));
    const rejected = list.filter((f) => !ACCEPTED_TYPES.includes(f.type));
    const fresh = accepted.map((file) => ({
      key: `${file.name}-${file.size}-${Math.random()}`,
      file,
    }));
    setItems((all) => [
      ...all,
      ...fresh.map((f) => ({
        key: f.key,
        name: f.file.name,
        size: f.file.size,
        status: "queued" as const,
        percent: 0,
      })),
      ...rejected.map((f) => ({
        key: `${f.name}-${Math.random()}`,
        name: f.name,
        size: f.size,
        status: "failed" as const,
        percent: 0,
        error: "Not a JPEG, PNG, WebP or TIFF",
      })),
    ]);
    queue.current.push(...fresh);
    pump();
  };

  const clearFinished = () =>
    setItems((all) =>
      all.filter((i) => i.status !== "done" && i.status !== "failed"),
    );
  const busy = items.some(
    (i) =>
      i.status === "queued" ||
      i.status === "uploading" ||
      i.status === "processing",
  );

  return { items, add, clearFinished, busy };
}
