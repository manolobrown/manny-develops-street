import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import Image from "next/image";
import Link from "next/link";
import { AdminPage } from "@/components/admin/AdminPage";
import { Badge } from "@/components/admin/bits";
import { label, plural } from "@/components/admin/ui";
import { SERIES } from "@/content/series";
import { seriesCover } from "@/lib/photos";
import { adminSeriesPhotos } from "@/lib/photos-live";

export const metadata: Metadata = { title: "Portfolio" };

export default async function AdminPortfolioPage() {
  await requireAdmin();
  const series = await Promise.all(
    SERIES.map(async (s) => {
      const photos = await adminSeriesPhotos(s.slug);
      return {
        series: s,
        cover: seriesCover(s),
        total: photos.length,
        live: photos.filter((p) => p.source === "lightroom").length,
        hidden: photos.filter((p) => p.hidden).length,
      };
    }),
  );
  const frames = series.reduce((n, s) => n + s.total, 0);

  return (
    <AdminPage title="Portfolio" meta={`${plural(series.length, "series", "series")} · ${plural(frames, "frame")} · public on /work`}>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-5 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {series.map(({ series: s, cover, total, live, hidden }) => (
          <li key={s.slug} className="group min-w-0">
            <Link href={`/admin/portfolio/${s.slug}`} className="block">
              <div className="relative aspect-[4/3] overflow-hidden bg-bg-2">
                <Image
                  src={cover.src}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 30vw, 90vw"
                  placeholder="blur"
                  blurDataURL={cover.blurDataURL}
                  className="object-cover transition-transform duration-[var(--dur-base)] ease-editorial group-hover:scale-[1.02]"
                />
                <span className="absolute top-2 left-2">
                  <Badge tone="strong">{s.status}</Badge>
                </span>
              </div>
              <p className="m-0 mt-3 text-[15px] group-hover:underline group-hover:underline-offset-4">
                <span className={`${label} mr-2 text-ink-3`}>{s.number}</span>
                {s.title}
              </p>
            </Link>
            <p className={`m-0 mt-1 ${label} text-ink-3`}>
              {plural(total, "frame")} · {live} from Lightroom{hidden ? ` · ${hidden} hidden` : ""}
            </p>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
