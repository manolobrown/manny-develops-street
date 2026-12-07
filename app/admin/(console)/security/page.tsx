import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminPage } from "@/components/admin/AdminPage";
import { SecurityPanel } from "@/components/admin/auth/SecurityPanel";
import { requireAdmin } from "@/lib/admin/auth";
import { describeDevice } from "@/lib/admin/auth-emails";
import { mfaRequired } from "@/lib/admin/auth-rules";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Security" };

export default async function SecurityPage() {
  const { session, gate } = await requireAdmin({ allowSetup: true });
  if (gate === "setup") redirect("/admin/security/setup");
  const h = await headers();
  const [sessions, passkeys] = await Promise.all([auth.api.listSessions({ headers: h }), auth.api.listPasskeys({ headers: h })]);
  const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

  return (
    <AdminPage title="Security" meta="Password · second factor · signed-in browsers">
      <SecurityPanel
        email={session.user.email}
        twoFactorEnabled={!!session.user.twoFactorEnabled}
        mfaRequired={mfaRequired(process.env)}
        passkeys={passkeys.map((p) => ({ id: p.id, name: p.name ?? null, createdAt: iso(p.createdAt), deviceType: p.deviceType }))}
        sessions={sessions
          .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
          .map((s) => ({
            id: s.id,
            current: s.id === session.session.id,
            device: describeDevice(s.userAgent ?? null),
            ip: s.ipAddress ?? null,
            createdAt: iso(s.createdAt)!,
            updatedAt: iso(s.updatedAt)!,
          }))}
      />
    </AdminPage>
  );
}
