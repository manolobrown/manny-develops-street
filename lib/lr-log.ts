import "server-only";
import { after } from "next/server";
import { SERIES } from "@/content/series";
import { sql } from "@/lib/db";

/*
 * Records what the Lightroom plugin does (db/migrations/010_lr_events.sql),
 * for /admin/lightroom. Every /api/lr handler is wrapped in withLrLog. The row
 * is written after the response is sent, and a logging failure is only
 * printed: it never slows down or fails a publish.
 */

export type LrAction =
  | "connection"
  | "gallery.create"
  | "gallery.update"
  | "gallery.delete"
  | "gallery.new-link"
  | "gallery-photo.publish"
  | "gallery-photo.republish"
  | "gallery-photo.delete"
  | "photo.publish"
  | "photo.republish"
  | "photo.delete"
  | "comment.post";

type Params = Record<string, string | string[] | undefined>;
type Ctx = { params: Promise<Params> };

const UUID = /^[0-9a-f-]{36}$/i;
const GALLERY_PHOTO = /^gp[A-Za-z0-9]{14}$/;

/** "ad-14" → the series whose code is AD. */
function seriesOfFrame(id: string): string | null {
  const code = id.split("-")[0]?.toUpperCase();
  return SERIES.find((s) => s.code === code)?.slug ?? null;
}

type Subject = { galleryId: string | null; galleryTitle: string | null; photoId: string | null; seriesSlug: string | null };

/** The gallery (id and title) a gallery or gallery photo belongs to, if it still exists. */
async function galleryFor(galleryId: string | null, photoId: string | null) {
  if (galleryId && UUID.test(galleryId)) {
    const rows = (await sql()`select id, title from galleries where id = ${galleryId}`) as { id: string; title: string }[];
    return rows[0] ?? { id: galleryId, title: null };
  }
  if (photoId && GALLERY_PHOTO.test(photoId)) {
    const rows = (await sql()`
      select g.id, g.title from gallery_photos p join galleries g on g.id = p.gallery_id where p.id = ${photoId}
    `) as { id: string; title: string }[];
    return rows[0] ?? null;
  }
  return null;
}

async function subjectOf(params: Params, body: Record<string, unknown> | null, action: LrAction): Promise<Subject> {
  const p = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : null);
  const bodyId = typeof body?.id === "string" ? body.id : null;
  const bodyGallery = typeof body?.galleryId === "string" ? body.galleryId : null;

  let galleryId = action.startsWith("gallery.") ? (p("id") ?? (action === "gallery.create" ? bodyId : null)) : null;
  if (action === "gallery-photo.publish") galleryId = p("id");
  if (action === "gallery-photo.republish" && bodyGallery) galleryId = bodyGallery;

  let photoId: string | null = null;
  if (action === "gallery-photo.publish") photoId = bodyId;
  else if (action.startsWith("gallery-photo.")) photoId = p("photoId");
  else if (action.startsWith("photo.")) photoId = p("id") ?? bodyId;

  const gallery = await galleryFor(galleryId, photoId);
  return {
    galleryId: gallery?.id ?? null,
    galleryTitle: gallery?.title ?? null,
    photoId,
    seriesSlug: action.startsWith("photo.") && photoId ? seriesOfFrame(photoId) : null,
  };
}

async function readJson(res: Response | undefined): Promise<Record<string, unknown> | null> {
  if (!res || !res.headers.get("content-type")?.includes("json")) return null;
  try {
    const body = await res.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Wraps an /api/lr route handler so each authenticated call is logged.
 * Calls without a valid token (401/503 from requireToken) aren't: they're
 * not the plugin, and scanners would flood the log.
 */
export function withLrLog<C extends Ctx | undefined>(action: LrAction, handler: (request: Request, ctx: C) => Promise<Response>) {
  return async (request: Request, ctx: C): Promise<Response> => {
    const started = Date.now();
    // Routes without dynamic segments get a context whose params is undefined.
    const params: Params = (ctx?.params ? await ctx.params : null) ?? {};
    // A delete removes what it names: find its gallery first.
    const before = action.endsWith(".delete") ? await subjectOf(params, null, action).catch(() => null) : null;

    let response: Response | undefined;
    let thrown: unknown;
    try {
      response = await handler(request, ctx);
      return response;
    } catch (err) {
      thrown = err;
      throw err;
    } finally {
      const copy = response?.clone();
      const status = response?.status ?? 500;
      const duration = Date.now() - started;
      const path = new URL(request.url).pathname;
      if (status !== 401 && status !== 503) {
        after(async () => {
          try {
            const body = await readJson(copy);
            const ok = !thrown && status < 400;
            const error = ok
              ? null
              : thrown instanceof Error
                ? thrown.message
                : String(body?.message ?? body?.error ?? `HTTP ${status}`);
            const s = before ?? (await subjectOf(params, body, action));
            await sql()`
              insert into lr_events (action, method, path, status, ok, error, duration_ms, gallery_id, gallery_title, photo_id, series_slug)
              values (${action}, ${request.method}, ${path}, ${status}, ${ok}, ${error?.slice(0, 1000) ?? null}, ${duration},
                      ${s.galleryId}, ${s.galleryTitle}, ${s.photoId}, ${s.seriesSlug})
            `;
            // Keep about three months; prune now and then rather than on every call.
            if (Math.random() < 0.02) await sql()`delete from lr_events where at < now() - interval '90 days'`;
          } catch (err) {
            console.error("[lr-log] could not record", action, err);
          }
        });
      }
    }
  };
}
