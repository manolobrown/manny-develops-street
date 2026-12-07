import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * First gate for /admin: no admin session cookie → the sign-in page, with
 * ?next= so you land back where you were. This only checks that a cookie is
 * present (no database here); the real check, of the session, the admin
 * allow-list and the second factor, is requireAdmin() in every admin page,
 * server action and route handler (lib/admin/auth.ts).
 *
 * Also sets headers that keep admin pages out of caches and frames.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === "/admin/login" || pathname.startsWith("/admin/login/");

  if (!isLogin && pathname.startsWith("/admin") && !getSessionCookie(request, { cookiePrefix: "mp_admin" })) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    // Only for page views; a fetch or form post gets the redirect without a return path.
    if (request.method === "GET") url.searchParams.set("next", pathname + search);
    return withSecurityHeaders(NextResponse.redirect(url));
  }
  return withSecurityHeaders(NextResponse.next());
}

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/auth/:path*"],
};
