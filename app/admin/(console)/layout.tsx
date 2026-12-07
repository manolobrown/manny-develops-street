import type { Metadata } from "next";
import { Sidebar, type NavItem } from "@/components/admin/Sidebar";
import { pendingCommentCount } from "@/lib/admin/dashboard";
import { requireAdmin } from "@/lib/admin/auth";
import { lrErrorCount } from "@/lib/admin/lightroom";

// Every admin page is private and always fresh. The layout checks the session,
// and so does every page (layouts aren't re-run on client navigation).
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminLayout(props: LayoutProps<"/admin">) {
  const { session, gate } = await requireAdmin({ allowSetup: true });
  if (gate === "setup") {
    // Signed in, but no second factor yet: only the setup screen, no admin around it.
    return (
      <div data-theme="dark" className="min-h-dvh bg-bg text-ink">
        {props.children}
      </div>
    );
  }

  // The badge is a nicety: a database hiccup shouldn't take the admin down.
  const [pending, lrErrors] = await Promise.all([pendingCommentCount().catch(() => 0), lrErrorCount()]);
  const items: NavItem[] = [
    { href: "/admin", title: "Dashboard" },
    { href: "/admin/galleries", title: "Galleries" },
    { href: "/admin/portfolio", title: "Portfolio" },
    { href: "/admin/comments", title: "Comments", count: pending },
    { href: "/admin/lightroom", title: "Lightroom", count: lrErrors, alarm: true },
    { href: "/admin/site", title: "Site" },
    { href: "/admin/security", title: "Security" },
  ];

  return (
    // Pinned dark, whatever theme the visitor picked on the public site.
    <div data-theme="dark" className="flex min-h-dvh flex-col bg-bg text-ink md:flex-row">
      <Sidebar items={items} email={session.user.email} />
      {props.children}
    </div>
  );
}
