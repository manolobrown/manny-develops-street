import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import Image from "next/image";
import Link from "next/link";
import { AdminPage, Section } from "@/components/admin/AdminPage";
import { EmptyState } from "@/components/admin/bits";
import { Tabs } from "@/components/admin/Tabs";
import { label, plural } from "@/components/admin/ui";
import { findSeries } from "@/content/series";
import { duplicateGalleries } from "@/lib/admin/dashboard";
import { existingGalleries, lrStatus, recentLrEvents, thumbsFor } from "@/lib/admin/lightroom";
import { ago, describeGroup, groupEvents, type LrGroup } from "@/lib/admin/lr-group";

export const metadata: Metadata = { title: "Lightroom" };

const DAYS = 30;
const THUMBS = 8;

/** "Today", "Yesterday", "Monday, December 1": the day headings of the log (New York time). */
function dayLabel(iso: string, now: Date): string {
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", dateStyle: "short" });
  const day = fmt(new Date(iso));
  if (day === fmt(now)) return "Today";
  if (day === fmt(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" });
}
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

/** Where a log line links to in the admin, if it still exists. */
function hrefFor(g: LrGroup, live: Set<string>): string | null {
  if (g.galleryId && live.has(g.galleryId)) return `/admin/galleries/${g.galleryId}`;
  if (g.seriesSlug && findSeries(g.seriesSlug)) return `/admin/portfolio/${g.seriesSlug}`;
  return null;
}

export default async function AdminLightroomPage(props: PageProps<"/admin/lightroom">) {
  await requireAdmin();
  const search = await props.searchParams;
  // ?tab= from the tabs; ?filter= is what the dashboard links to.
  const errorsOnly = search.tab === "errors" || search.filter === "errors";
  const [status, events, duplicates] = await Promise.all([lrStatus(), recentLrEvents({ days: DAYS, errorsOnly }), duplicateGalleries()]);
  const groups = groupEvents(events);
  const [thumbs, live] = await Promise.all([
    thumbsFor([...new Set(groups.flatMap((g) => g.photoIds.slice(0, THUMBS)))]),
    existingGalleries([...new Set(groups.map((g) => g.galleryId).filter((id): id is string => !!id))]),
  ]);

  const now = new Date();
  const days: { label: string; groups: LrGroup[] }[] = [];
  for (const g of groups) {
    const d = dayLabel(g.last, now);
    if (days.at(-1)?.label === d) days.at(-1)!.groups.push(g);
    else days.push({ label: d, groups: [g] });
  }

  return (
    <AdminPage title="Lightroom" meta={`What the publish plugin did · last ${DAYS} days`}>
      <dl className="-mt-8 mb-10 grid grid-cols-2 border-b border-line-hair md:grid-cols-4">
        {(
          [
            ["Last contact", status.lastContact ? ago(status.lastContact) : "Never", false],
            ["Last publish", status.lastPublish ? ago(status.lastPublish) : "Never", false],
            ["Photos published, 7 days", String(status.published7d), false],
            ["Errors, 7 days", String(status.errors7d), status.errors7d > 0],
          ] as const
        ).map(([name, value, alarm]) => (
          <div key={name} className="border-line-hair px-4 py-5 odd:border-r md:border-r md:last:border-r-0">
            <dt className={`${label} text-ink-3`}>{name}</dt>
            <dd className={`m-0 mt-2 font-mono text-[22px] tabular-nums ${alarm ? "text-accent" : "text-ink"}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {duplicates.length > 0 && !errorsOnly && (
        <Section title="Possible duplicate galleries" aside={plural(duplicates.length, "title")} className="mb-12">
          <p className="m-0 mb-4 max-w-2xl text-[14px] text-ink-2">
            These galleries share a title. That usually means a collection was published again as a new gallery. Open each one, keep
            the right copy, and delete the other here and in Lightroom.
          </p>
          <ul className="m-0 list-none p-0">
            {duplicates.map((d) => (
              <li key={d.title} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b border-line-hair py-3">
                <span className="text-ink">“{d.title}”</span>
                {d.galleries.map((g, i) => (
                  <Link key={g.id} href={`/admin/galleries/${g.id}`} className={`${label} text-ink-3 underline hover:text-ink`}>
                    Copy {i + 1}: {plural(g.photos, "photo")}, made{" "}
                    {new Date(g.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </Link>
                ))}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Tabs
        base="/admin/lightroom"
        active={errorsOnly ? "errors" : "all"}
        tabs={[
          { id: "all", title: "All activity" },
          { id: "errors", title: "Errors", count: status.errors7d || undefined },
        ]}
      />

      {groups.length === 0 ? (
        <EmptyState title={errorsOnly ? "No errors" : "Nothing yet"}>
          {errorsOnly
            ? `Nothing failed in the last ${DAYS} days.`
            : "Publish from Lightroom and it shows up here. The log starts with this version of the site."}
        </EmptyState>
      ) : (
        <div className="max-w-4xl">
          {days.map((day) => (
            <section key={day.label} className="mb-10">
              <h2 className={`m-0 mb-1 ${label} font-normal text-ink-2`}>{day.label}</h2>
              <ol className="m-0 list-none border-l border-line-hair p-0">
                {day.groups.map((g) => {
                  const href = hrefFor(g, live);
                  const title = describeGroup(g, g.seriesSlug ? findSeries(g.seriesSlug)?.title : undefined);
                  const shown = g.photoIds.slice(0, THUMBS).filter((id) => thumbs[id]);
                  const more = g.photoIds.length - shown.length;
                  return (
                    <li key={g.key} className="relative py-3 pl-6">
                      <span
                        aria-hidden
                        className={`absolute top-[1.15rem] -left-[4.5px] size-2 ${g.ok ? "bg-ink-3" : "bg-accent"}`}
                      />
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <time dateTime={g.last} className={`${label} w-16 shrink-0 text-ink-3`}>
                          {time(g.last)}
                        </time>
                        {href ? (
                          <Link href={href} className={`text-[15px] hover:underline hover:underline-offset-4 ${g.ok ? "text-ink" : "text-accent"}`}>
                            {title}
                          </Link>
                        ) : (
                          <span className={`text-[15px] ${g.ok ? "text-ink" : "text-accent"}`}>{title}</span>
                        )}
                        {time(g.first) !== time(g.last) && (
                          <span className={`${label} text-ink-3`}>from {time(g.first)}</span>
                        )}
                      </div>
                      {g.errors.length > 0 && (
                        <ul className="m-0 mt-1.5 list-none pl-20 font-mono text-[12px] text-accent">
                          {g.errors.slice(0, 3).map((e) => (
                            <li key={e}>{e}</li>
                          ))}
                        </ul>
                      )}
                      {shown.length > 0 && (
                        <div className="mt-2 flex items-center gap-1.5 pl-20">
                          {shown.map((id) => (
                            <Image
                              key={id}
                              src={thumbs[id].src}
                              alt=""
                              width={thumbs[id].width}
                              height={thumbs[id].height}
                              sizes="48px"
                              placeholder="blur"
                              blurDataURL={thumbs[id].blurDataURL}
                              className="size-12 object-cover"
                            />
                          ))}
                          {more > 0 && <span className={`${label} ml-1 text-ink-3`}>+{more}</span>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </AdminPage>
  );
}
