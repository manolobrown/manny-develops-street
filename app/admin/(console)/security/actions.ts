"use server";

import { headers } from "next/headers";
import { requireAdmin } from "@/lib/admin/auth";
import { auth } from "@/lib/auth";

/**
 * Signs out one of your other browsers, by session id. Session tokens are
 * bearer secrets, so they never leave the server: the page only sees ids.
 */
export async function revokeSessionById(id: string): Promise<{ error: { message: string } | null }> {
  const { session } = await requireAdmin({ allowSetup: true });
  const h = await headers();
  const sessions = await auth.api.listSessions({ headers: h });
  const target = sessions.find((s) => s.id === id && s.userId === session.user.id);
  if (!target) return { error: { message: "That session has already ended." } };
  await auth.api.revokeSession({ body: { token: target.token }, headers: h });
  return { error: null };
}
