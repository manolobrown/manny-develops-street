import type { Metadata } from "next";
import Link from "next/link";
import { SetupWizard } from "@/components/admin/auth/SetupWizard";
import { requireAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Set up a second factor" };

/**
 * Required the first time you sign in on the live site without a second
 * factor (the admin layout shows only this page until it's done), and
 * reachable from Security to add another passkey or the authenticator app.
 */
export default async function SetupPage(props: PageProps<"/admin/security/setup">) {
  const { gate } = await requireAdmin({ allowSetup: true });
  const method = (await props.searchParams).method;
  return (
    <div className="min-w-0 flex-1">
      {gate === "ok" && (
        <Link href="/admin/security" className="mx-6 mt-8 inline-block font-mono text-[11px] tracking-[0.08em] text-ink-3 uppercase hover:text-ink md:mx-10">
          ← Security
        </Link>
      )}
      <SetupWizard required={gate === "setup"} initial={method === "totp" || method === "passkey" ? method : undefined} />
    </div>
  );
}
