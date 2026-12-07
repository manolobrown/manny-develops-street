import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import Link from "next/link";
import { AdminPage, Section } from "@/components/admin/AdminPage";
import { GalleryCard } from "@/components/admin/GalleryCard";
import { label, plural } from "@/components/admin/ui";
import {
  dashboardTotals,
  duplicateGalleries,
  galleriesMissingAlt,
  pendingCommentCount,
} from "@/lib/admin/dashboard";
import { lrStatus } from "@/lib/admin/lightroom";
import { ago } from "@/lib/admin/lr-group";
import { adminGallerySummaries } from "@/lib/galleries/db";
import { getAllPhotos } from "@/lib/photos";

// Same segment as the admin layout, so its title template doesn't apply here.
export const metadata: Metadata = { title: { absolute: "Dashboard · Admin" } };

type Task = { href: string; title: string; detail: string };

export default async function AdminDashboard() {
  await requireAdmin();
  const [totals, pending, duplicates, missingAlt, galleries, lr] = await Promise.all([
    dashboardTotals(),
    pendingCommentCount(),
    duplicateGalleries(),
    galleriesMissingAlt(),
    adminGallerySummaries(),
    lrStatus(),
  ]);
  const portfolioPhotos = getAllPhotos().length + totals.livePortfolioPhotos;

  // Everything that needs a decision, each linking to where it gets fixed.
  const tasks: Task[] = [
    ...(lr.errors7d
      ? [{ href: "/admin/lightroom?filter=errors", title: `Lightroom hit ${plural(lr.errors7d, "error")} this week`, detail: "Lightroom" }]
      : []),
    ...(pending
      ? [{ href: "/admin/comments", title: `${plural(pending, "comment")} waiting for approval`, detail: "Portfolio" }]
      : []),
    ...duplicates.map((d) => ({
      href: "/admin/lightroom",
      title: `“${d.title}” exists ${d.galleries.length} times`,
      detail: "Possible duplicate",
    })),
    ...missingAlt.map((m) => ({
      href: `/admin/galleries/${m.galleryId}`,
      title: `${plural(m.count, "photo")} without alt text`,
      detail: m.title,
    })),
  ];

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <AdminPage
      title="Dashboard"
      meta={`${today} · ${lr.lastPublish ? `Lightroom last published ${ago(lr.lastPublish)}` : "No Lightroom publishes logged yet"}`}
    >
      <dl className="-mt-8 grid grid-cols-2 border-b border-line-hair md:grid-cols-4">
        {[
          ["Galleries", totals.galleries, "/admin/galleries"],
          ["Gallery photos", totals.galleryPhotos, "/admin/galleries"],
          ["Portfolio photos", portfolioPhotos, null],
          ["Visitors, 30 days", totals.visitors30d, null],
        ].map(([name, value, href]) => (
          <div key={name as string} className="border-line-hair px-4 py-5 odd:border-r md:border-r md:last:border-r-0">
            <dt className={`${label} text-ink-3`}>{name}</dt>
            <dd className="m-0 mt-2 font-mono text-[28px] text-ink tabular-nums">
              {href ? <Link href={href as string}>{value}</Link> : value}
            </dd>
          </div>
        ))}
      </dl>

      <Section title="Needs attention" aside={tasks.length ? plural(tasks.length, "item") : undefined} className="mt-12">
        {tasks.length === 0 ? (
          <p className="m-0 text-ink-2">All clear. Nothing is waiting on you.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {tasks.map((t, i) => (
              <li key={`${t.href}-${i}`} className="border-b border-line-hair last:border-b-0">
                <Link href={t.href} className="group flex items-baseline justify-between gap-4 py-3">
                  <span className="text-ink group-hover:underline group-hover:underline-offset-4">{t.title}</span>
                  <span className={`${label} shrink-0 text-ink-3`}>{t.detail} →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Recent galleries"
        aside={
          <Link href="/admin/galleries" className="hover:text-ink">
            All {totals.galleries} →
          </Link>
        }
      >
        {galleries.length === 0 ? (
          <p className="m-0 text-ink-2">No galleries yet.</p>
        ) : (
          <ul className="m-0 grid list-none grid-cols-2 gap-x-5 gap-y-8 p-0 lg:grid-cols-4">
            {galleries.slice(0, 4).map((g) => (
              <GalleryCard key={g.id} gallery={g} />
            ))}
          </ul>
        )}
      </Section>
    </AdminPage>
  );
}
