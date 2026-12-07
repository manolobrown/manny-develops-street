import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, type AdminSession } from "@/lib/auth";
import { adminGate, mfaRequired, parseAllowlist, type Gate } from "./auth-rules";

/*
 * The real admin check. proxy.ts only looks for a session cookie; this
 * verifies the session in the database, the ADMIN_EMAILS allow-list and the
 * second factor. Every admin layout, server action and route handler calls
 * one of these, so a forged or stale cookie never reaches data.
 */

export async function getAdminSession(h?: Headers): Promise<AdminSession | null> {
  return auth.api.getSession({ headers: h ?? (await headers()) });
}

export function gateFor(session: AdminSession | null): Gate {
  return adminGate({
    session: session
      ? {
          email: session.user.email,
          twoFactorEnabled: !!session.user.twoFactorEnabled,
          authMethod: (session.session as { authMethod?: string | null }).authMethod ?? null,
        }
      : null,
    allowlist: parseAllowlist(process.env.ADMIN_EMAILS),
    requireMfa: mfaRequired(process.env),
  });
}

/**
 * For admin pages and server actions. Redirects to sign-in, or to second-factor
 * setup, when needed. `allowSetup` lets the setup and security pages through
 * before a second factor exists.
 */
export async function requireAdmin({ allowSetup = false } = {}): Promise<{ session: AdminSession; gate: Gate }> {
  const session = await getAdminSession();
  const gate = gateFor(session);
  if (gate === "signin") redirect("/admin/login");
  if (gate === "forbidden") redirect("/admin/login?error=forbidden");
  if (gate === "setup" && !allowSetup) redirect("/admin/security/setup");
  return { session: session!, gate };
}

/** For route handlers: null when allowed, otherwise the response to send. */
export async function requireAdminApi(request: Request): Promise<Response | null> {
  const gate = gateFor(await getAdminSession(request.headers));
  if (gate === "ok") return null;
  return Response.json(
    { error: gate === "signin" ? "Sign in to the admin first." : gate === "forbidden" ? "Not an admin account." : "Set up a second factor first." },
    { status: gate === "signin" ? 401 : 403, headers: { "Cache-Control": "no-store" } },
  );
}
