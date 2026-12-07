import { NextResponse, type NextRequest } from "next/server";

/**
 * HTTP Basic Auth for /admin. Any username; the password is ADMIN_PASSWORD.
 * Without ADMIN_PASSWORD set, /admin is closed entirely.
 */
export function proxy(request: NextRequest) {
  const expected = process.env.ADMIN_PASSWORD;
  const header = request.headers.get("authorization") ?? "";
  if (expected && header.startsWith("Basic ")) {
    let decoded = "";
    try {
      decoded = atob(header.slice(6));
    } catch {
      // Malformed header: fall through to the challenge.
    }
    const password = decoded.slice(decoded.indexOf(":") + 1);
    if (decoded.includes(":") && safeEqual(password, expected)) return NextResponse.next();
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Admin", charset="UTF-8"', "Cache-Control": "no-store" },
  });
}

/** Constant-time string compare (length still leaks, which is fine for a random password). */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
