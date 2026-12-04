import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "@/lib/db";

export type CommentSource = "web" | "lightroom" | "gallery";
export type CommentStatus = "pending" | "approved" | "rejected";
export type ModerationAction = "approve" | "reject";

/** What visitors see. Email and IP hash never leave the server. */
export type PublicComment = { id: string; name: string; body: string; createdAt: string; source: CommentSource };

export type AdminComment = PublicComment & {
  photoId: string;
  email: string | null;
  status: CommentStatus;
};

/** At most this many comments per visitor in RATE_WINDOW_MIN minutes. */
export const RATE_LIMIT = 5;
const RATE_WINDOW_MIN = 10;

function secret(): string {
  const s = process.env.COMMENT_SIGNING_SECRET;
  if (!s) throw new Error("COMMENT_SIGNING_SECRET is not set");
  return s;
}

const hmac = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

/** Signature for a one-click moderation link in the notification email. */
export function signModeration(id: string, action: ModerationAction): string {
  return hmac(`moderate:${id}:${action}`);
}

export function verifyModeration(id: string, action: ModerationAction, sig: string): boolean {
  const expected = Buffer.from(signModeration(id, action));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Keyed hash of the client IP, so the raw address is never stored. */
export function hashIp(ip: string): string {
  return hmac(`ip:${ip}`);
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}

type Row = {
  id: string;
  photo_id: string;
  name: string;
  email: string | null;
  body: string;
  status: CommentStatus;
  source: CommentSource;
  created_at: string | Date;
};

const toPublic = (r: Row): PublicComment => ({
  id: r.id,
  name: r.name,
  body: r.body,
  source: r.source,
  createdAt: new Date(r.created_at).toISOString(),
});

const toAdmin = (r: Row): AdminComment => ({ ...toPublic(r), photoId: r.photo_id, email: r.email, status: r.status });

export async function approvedComments(photoId: string): Promise<PublicComment[]> {
  const rows = (await sql()`
    select id, name, body, source, created_at from comments
    where photo_id = ${photoId} and status = 'approved'
    order by created_at asc
    limit 500
  `) as Row[];
  return rows.map(toPublic);
}

export async function recentCountForIp(ipHash: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from comments
    where ip_hash = ${ipHash} and created_at > now() - make_interval(mins => ${RATE_WINDOW_MIN})
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}

export async function createComment(input: {
  photoId: string;
  name: string;
  email: string | null;
  body: string;
  ipHash: string;
}): Promise<string> {
  const rows = (await sql()`
    insert into comments (photo_id, name, email, body, ip_hash)
    values (${input.photoId}, ${input.name}, ${input.email}, ${input.body}, ${input.ipHash})
    returning id
  `) as { id: string }[];
  return rows[0].id;
}

export async function getComment(id: string): Promise<AdminComment | null> {
  const rows = (await sql()`
    select id, photo_id, name, email, body, status, source, created_at from comments where id = ${id}
  `) as Row[];
  return rows[0] ? toAdmin(rows[0]) : null;
}

export async function setStatus(id: string, status: CommentStatus): Promise<boolean> {
  const rows = (await sql()`
    update comments
    set status = ${status},
        approved_at = case when ${status} = 'approved' then coalesce(approved_at, now()) else null end
    where id = ${id}
    returning id
  `) as { id: string }[];
  return rows.length > 0;
}

export async function deleteComment(id: string): Promise<void> {
  await sql()`delete from comments where id = ${id}`;
}

/** Portfolio comments for /admin/comments: pending first, then newest. */
export async function listForAdmin(limit = 200): Promise<AdminComment[]> {
  const rows = (await sql()`
    select id, photo_id, name, email, body, status, source, created_at from comments
    where photo_id !~ '^gp[A-Za-z0-9]{14}$'  -- shared-gallery comments live in /admin/galleries
    order by (status = 'pending') desc, created_at desc
    limit ${limit}
  `) as Row[];
  return rows.map(toAdmin);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Approved comments for several frames at once (Lightroom's comment sync). */
export async function approvedForPhotos(photoIds: string[]): Promise<Record<string, PublicComment[]>> {
  const out: Record<string, PublicComment[]> = Object.fromEntries(photoIds.map((id) => [id, []]));
  if (photoIds.length === 0) return out;
  const rows = (await sql()`
    select c.id, c.photo_id, coalesce(v.name, c.name) as name, c.body, c.source, c.created_at
    from comments c left join gallery_visitors v on v.id = c.visitor_id
    where c.photo_id = any(${photoIds}) and c.status = 'approved'
    order by c.created_at asc
  `) as Row[];
  for (const r of rows) out[r.photo_id]?.push(toPublic(r));
  return out;
}

/** A reply written in Lightroom's Comments panel: from the photographer, so approved straight away. */
export async function createOwnerComment(photoId: string, name: string, body: string): Promise<string> {
  const rows = (await sql()`
    insert into comments (photo_id, name, body, status, source, approved_at)
    values (${photoId}, ${name}, ${body}, 'approved', 'lightroom', now())
    returning id
  `) as { id: string }[];
  return rows[0].id;
}

// ── Shared galleries ────────────────────────────────────────────────────

/** A visitor's comment in a shared gallery: approved straight away (only people with the link see it). */
export async function createGalleryComment(input: {
  photoId: string;
  visitorId: string | null;
  name: string;
  body: string;
  ipHash: string | null;
  source?: "gallery" | "lightroom";
}): Promise<PublicComment> {
  const rows = (await sql()`
    insert into comments (photo_id, visitor_id, name, body, status, source, ip_hash, approved_at)
    values (${input.photoId}, ${input.visitorId}, ${input.name}, ${input.body}, 'approved',
            ${input.source ?? "gallery"}, ${input.ipHash}, now())
    returning id, name, body, source, created_at
  `) as Row[];
  return toPublic(rows[0]);
}

/**
 * Comments on one gallery photo. A visitor's current name wins over the one
 * stored with the comment, so adding a name later shows on earlier comments.
 */
export async function galleryComments(photoId: string): Promise<PublicComment[]> {
  const rows = (await sql()`
    select c.id, coalesce(v.name, c.name) as name, c.body, c.source, c.created_at
    from comments c left join gallery_visitors v on v.id = c.visitor_id
    where c.photo_id = ${photoId} and c.status = 'approved'
    order by c.created_at asc
    limit 500
  `) as Row[];
  return rows.map(toPublic);
}

/** Comments this visitor posted in the last 10 minutes (gallery rate limit). */
export async function recentCountForVisitor(visitorId: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from comments
    where visitor_id = ${visitorId} and created_at > now() - interval '10 minutes'
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}
