import Image from "next/image";
import Link from "next/link";
import type { GallerySummary } from "@/lib/galleries/db";
import { Badge } from "./bits";
import { label, plural } from "./ui";

/** A gallery in the grid: its cover photo first, then title and counts. */
export function GalleryCard({ gallery: g }: { gallery: GallerySummary }) {
  return (
    <li className="group min-w-0">
      <Link href={`/admin/galleries/${g.id}`} className="block">
        <div className="relative aspect-[4/3] overflow-hidden bg-bg-2">
          {g.cover ? (
            <Image
              src={g.cover.src}
              alt=""
              fill
              sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 90vw"
              placeholder={g.cover.blurDataURL ? "blur" : "empty"}
              blurDataURL={g.cover.blurDataURL || undefined}
              className="object-cover transition-transform duration-[var(--dur-base)] ease-editorial group-hover:scale-[1.02]"
            />
          ) : (
            <span className={`${label} absolute inset-0 grid place-items-center text-ink-3`}>No photos yet</span>
          )}
          <span className="absolute top-2 left-2 flex gap-1">
            {g.hasPassword && <Badge tone="strong">Password</Badge>}
            {g.allowDownloads && <Badge tone="strong">Downloads</Badge>}
          </span>
        </div>
        <p className="m-0 mt-3 truncate text-[15px] text-ink group-hover:underline group-hover:underline-offset-4">{g.title}</p>
      </Link>
      <p className={`m-0 mt-1 ${label} text-ink-3`}>
        {plural(g.photos, "photo")} · {g.favorites} ♥ · {plural(g.visitors, "visitor")}
      </p>
    </li>
  );
}
