import type { Metadata } from "next";
import { Sidebar, type NavItem } from "@/components/admin/Sidebar";
import { pendingCommentCount } from "@/lib/admin/dashboard";
import { lrErrorCount } from "@/lib/admin/lightroom";

// Every admin page is private (proxy.ts Basic Auth) and always fresh.
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminLayout(props: LayoutProps<"/admin">) {
  // The badge is a nicety: a database hiccup shouldn't take the admin down.
  const [pending, lrErrors] = await Promise.all([pendingCommentCount().catch(() => 0), lrErrorCount()]);
  const items: NavItem[] = [
    { href: "/admin", title: "Dashboard" },
    { href: "/admin/galleries", title: "Galleries" },
    { href: "/admin/portfolio", title: "Portfolio" },
    { href: "/admin/comments", title: "Comments", count: pending },
    { href: "/admin/lightroom", title: "Lightroom", count: lrErrors, alarm: true },
    { href: "/admin/site", title: "Site" },
  ];

  return (
    // Pinned dark, whatever theme the visitor picked on the public site.
    <div data-theme="dark" className="flex min-h-dvh flex-col bg-bg text-ink md:flex-row">
      <Sidebar items={items} />
      {props.children}
    </div>
  );
}
