import "server-only";
import { sql } from "@/lib/db";

/*
 * Read-only counts for the admin dashboard and sidebar. Each query is small
 * and runs on every admin request (the admin is force-dynamic).
 */

/** Portfolio comments waiting for approval. Gallery comments aren't moderated. */
export async function pendingCommentCount(): Promise<number> {
  const [row] = (await sql()`
    select count(*)::int as n from comments
    where status = 'pending' and photo_id !~ '^gp[A-Za-z0-9]{14}$'
  `) as { n: number }[];
  return row?.n ?? 0;
}

export type DuplicateGroup = { title: string; galleries: { id: string; photos: number; createdAt: string }[] };

/** Galleries sharing a title: usually a Lightroom collection published twice. */
export async function duplicateGalleries(): Promise<DuplicateGroup[]> {
  const rows = (await sql()`
    select g.id, g.title, g.created_at,
      (select count(*)::int from gallery_photos p where p.gallery_id = g.id) as photos
    from galleries g
    where lower(btrim(g.title)) in (
      select lower(btrim(title)) from galleries group by 1 having count(*) > 1
    )
    order by lower(btrim(g.title)), g.created_at
  `) as { id: string; title: string; created_at: string | Date; photos: number }[];
  const groups = new Map<string, DuplicateGroup>();
  for (const r of rows) {
    const key = r.title.trim().toLowerCase();
    const group = groups.get(key) ?? { title: r.title.trim(), galleries: [] };
    group.galleries.push({ id: r.id, photos: r.photos, createdAt: new Date(r.created_at).toISOString() });
    groups.set(key, group);
  }
  return [...groups.values()];
}

export type MissingAlt = { galleryId: string; title: string; count: number };

/** Gallery photos with no alt text, per gallery. */
export async function galleriesMissingAlt(): Promise<MissingAlt[]> {
  const rows = (await sql()`
    select g.id, g.title, count(*)::int as n
    from gallery_photos p join galleries g on g.id = p.gallery_id
    where btrim(p.alt) = ''
    group by g.id, g.title
    order by n desc
  `) as { id: string; title: string; n: number }[];
  return rows.map((r) => ({ galleryId: r.id, title: r.title, count: r.n }));
}

export type DashboardTotals = { galleries: number; galleryPhotos: number; livePortfolioPhotos: number; visitors30d: number };

export async function dashboardTotals(): Promise<DashboardTotals> {
  const [row] = (await sql()`
    select
      (select count(*)::int from galleries) as galleries,
      (select count(*)::int from gallery_photos) as gallery_photos,
      (select count(*)::int from photos) as live_photos,
      (select count(*)::int from gallery_visitors where last_seen_at > now() - interval '30 days') as visitors_30d
  `) as { galleries: number; gallery_photos: number; live_photos: number; visitors_30d: number }[];
  return {
    galleries: row.galleries,
    galleryPhotos: row.gallery_photos,
    livePortfolioPhotos: row.live_photos,
    visitors30d: row.visitors_30d,
  };
}
