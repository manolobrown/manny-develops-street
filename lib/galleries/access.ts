import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { galleryBySlug, type GalleryWithSecret } from "./db.ts";
import { ACCESS_TTL_SECONDS, accessCookie, checkAccess, readVisitor, visitorCookie } from "./tokens.ts";

/*
 * Who may see a gallery, and which visitor this browser is.
 * Cookies are keyed by gallery id (not slug), so "New link" keeps both.
 */

const accessName = (galleryId: string) => `g_a_${galleryId}`;
const visitorName = (galleryId: string) => `g_v_${galleryId}`;
const VISITOR_TTL_SECONDS = 365 * 24 * 60 * 60;

function secret(): string {
  const s = process.env.COMMENT_SIGNING_SECRET;
  if (!s) throw new Error("COMMENT_SIGNING_SECRET is not set");
  return s;
}

const now = () => Math.floor(Date.now() / 1000);

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

/** True if the gallery has no password, or this browser entered the current one. */
export async function hasAccess(gallery: GalleryWithSecret): Promise<boolean> {
  if (!gallery.hasPassword) return true;
  const jar = await cookies();
  return checkAccess(secret(), jar.get(accessName(gallery.id))?.value, gallery.id, gallery.accessVersion, now());
}

export async function grantAccess(gallery: GalleryWithSecret): Promise<void> {
  const jar = await cookies();
  jar.set(accessName(gallery.id), accessCookie(secret(), gallery.id, gallery.accessVersion, now()), cookieOptions(ACCESS_TTL_SECONDS));
}

export async function currentVisitor(galleryId: string): Promise<string | null> {
  const jar = await cookies();
  return readVisitor(secret(), jar.get(visitorName(galleryId))?.value, galleryId);
}

export async function rememberVisitor(galleryId: string, visitorId: string): Promise<void> {
  const jar = await cookies();
  jar.set(visitorName(galleryId), visitorCookie(secret(), galleryId, visitorId), cookieOptions(VISITOR_TTL_SECONDS));
}

export type GalleryContext = { gallery: GalleryWithSecret; visitorId: string | null };

/**
 * For pages: the gallery if this browser may see it, "locked" if it needs
 * the password, or null if there is no such gallery.
 */
export async function loadGallery(slug: string): Promise<GalleryContext | { locked: GalleryWithSecret } | null> {
  const gallery = await galleryBySlug(slug);
  if (!gallery) return null;
  if (!(await hasAccess(gallery))) return { locked: gallery };
  return { gallery, visitorId: await currentVisitor(gallery.id) };
}

/** For API routes: the gallery context, or a 404/401 response. */
export async function requireGallery(slug: string): Promise<GalleryContext | NextResponse> {
  const result = await loadGallery(slug);
  if (!result) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if ("locked" in result) return NextResponse.json({ error: "password_required" }, { status: 401 });
  return result;
}
