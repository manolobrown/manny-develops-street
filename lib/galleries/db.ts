import "server-only";
import { sql } from "@/lib/db";
import { hashPassword, newGalleryPhotoId, newGallerySlug, randomToken, verifyPassword } from "./tokens.ts";

/*
 * Data access for shared galleries (db/migrations/004_galleries.sql).
 * Nothing here checks access: routes do that through lib/galleries/access.ts.
 */

export type Gallery = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  allowDownloads: boolean;
  showNames: boolean;
  hasPassword: boolean;
  accessVersion: number;
  /** Link-preview photo; null = use the first photo. */
  coverPhotoId: string | null;
  /** Where the cover was chosen: the Lightroom keyword or the admin page. */
  coverSource: "lightroom" | "site" | null;
};

export type GalleryWithSecret = Gallery & { passwordHash: string | null };

export type GalleryPhoto = {
  id: string;
  galleryId: string;
  src: string;
  pathname: string;
  width: number;
  height: number;
  blurDataURL: string;
  alt: string;
  caption?: string;
  place?: string;
  year?: string;
  capturedAt?: string;
  /** 1-based place in the gallery's order (capture time, then publish time). */
  position: number;
};

export type FavoriteSummary = Record<string, { count: number; mine: boolean; names?: string[] }>;

type GalleryRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  allow_downloads: boolean;
  show_names: boolean;
  password_hash: string | null;
  access_version: number;
  cover_photo_id: string | null;
  cover_source: "lightroom" | "site" | null;
};

const toGallery = (r: GalleryRow): GalleryWithSecret => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  description: r.description,
  allowDownloads: r.allow_downloads,
  showNames: r.show_names,
  hasPassword: !!r.password_hash,
  accessVersion: r.access_version,
  coverPhotoId: r.cover_photo_id ?? null,
  coverSource: r.cover_source ?? null,
  passwordHash: r.password_hash,
});

/** The public shape: never includes the password hash. */
export function publicGallery(g: GalleryWithSecret): Gallery {
  const { passwordHash: _omit, ...rest } = g;
  void _omit;
  return rest;
}

// ── Galleries ───────────────────────────────────────────────────────────

export type GalleryInput = {
  id?: string;
  title: string;
  description: string | null;
  allowDownloads: boolean;
  showNames: boolean;
  /** undefined: keep the current password · null: remove it · string: set it. */
  password?: string | null;
};

export async function galleryById(id: string): Promise<GalleryWithSecret | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = (await sql()`select * from galleries where id = ${id}`) as GalleryRow[];
  return rows[0] ? toGallery(rows[0]) : null;
}

export async function galleryBySlug(slug: string): Promise<GalleryWithSecret | null> {
  if (!/^[A-Za-z0-9]{12,64}$/.test(slug)) return null;
  const rows = (await sql()`select * from galleries where slug = ${slug}`) as GalleryRow[];
  return rows[0] ? toGallery(rows[0]) : null;
}

/** Creates a gallery (no id) or updates one. Any password change bumps access_version. */
export async function upsertGallery(input: GalleryInput): Promise<GalleryWithSecret | null> {
  const description = input.description?.trim() || null;
  if (!input.id) {
    const hash = input.password ? hashPassword(input.password) : null;
    const rows = (await sql()`
      insert into galleries (slug, title, description, allow_downloads, show_names, password_hash)
      values (${newGallerySlug()}, ${input.title}, ${description}, ${input.allowDownloads}, ${input.showNames}, ${hash})
      returning *
    `) as GalleryRow[];
    return toGallery(rows[0]);
  }

  const current = await galleryById(input.id);
  if (!current) return null;
  let hash = current.passwordHash;
  let bump = 0;
  if (input.password === null && current.passwordHash) {
    hash = null;
    bump = 1;
  } else if (typeof input.password === "string" && input.password !== "") {
    // The plugin sends the password on every publish; only a different one ends existing access.
    if (!current.passwordHash || !verifyPassword(input.password, current.passwordHash)) {
      hash = hashPassword(input.password);
      bump = 1;
    }
  }
  const rows = (await sql()`
    update galleries set
      title = ${input.title}, description = ${description},
      allow_downloads = ${input.allowDownloads}, show_names = ${input.showNames},
      password_hash = ${hash}, access_version = access_version + ${bump}, updated_at = now()
    where id = ${input.id}
    returning *
  `) as GalleryRow[];
  return rows[0] ? toGallery(rows[0]) : null;
}

/** "New link": a fresh slug. Cookies are keyed by gallery id, so visitors keep their favorites. */
export async function rotateSlug(id: string): Promise<GalleryWithSecret | null> {
  const rows = (await sql()`
    update galleries set slug = ${newGallerySlug()}, updated_at = now() where id = ${id} returning *
  `) as GalleryRow[];
  return rows[0] ? toGallery(rows[0]) : null;
}

/** Deletes the gallery with its photos, visitors, favorites and comments. Returns Blob pathnames to remove. */
export async function deleteGallery(id: string): Promise<{ pathnames: string[] } | null> {
  const gallery = await galleryById(id);
  if (!gallery) return null;
  const photos = (await sql()`select id, pathname from gallery_photos where gallery_id = ${id}`) as {
    id: string;
    pathname: string;
  }[];
  const ids = photos.map((p) => p.id);
  if (ids.length) await sql()`delete from comments where photo_id = any(${ids})`;
  await sql()`delete from galleries where id = ${id}`;
  return { pathnames: photos.map((p) => p.pathname) };
}

// ── Photos ──────────────────────────────────────────────────────────────

type PhotoRow = {
  id: string;
  gallery_id: string;
  src: string;
  pathname: string;
  width: number;
  height: number;
  blur_data_url: string;
  alt: string;
  caption: string | null;
  place: string | null;
  year: string | null;
  captured_at: string | Date | null;
  position: number;
};

const toPhoto = (r: PhotoRow): GalleryPhoto => ({
  id: r.id,
  galleryId: r.gallery_id,
  src: r.src,
  pathname: r.pathname,
  width: r.width,
  height: r.height,
  blurDataURL: r.blur_data_url,
  alt: r.alt,
  caption: r.caption ?? undefined,
  place: r.place ?? undefined,
  year: r.year ?? undefined,
  capturedAt: r.captured_at ? new Date(r.captured_at).toISOString() : undefined,
  position: Number(r.position),
});

export async function listGalleryPhotos(galleryId: string): Promise<GalleryPhoto[]> {
  const rows = (await sql()`
    select *, row_number() over (order by captured_at asc nulls last, published_at asc, id asc) as position
    from gallery_photos where gallery_id = ${galleryId}
    order by position
  `) as PhotoRow[];
  return rows.map(toPhoto);
}

/** One photo with its position in its gallery. */
export async function galleryPhoto(photoId: string): Promise<GalleryPhoto | null> {
  if (!/^gp[A-Za-z0-9]{14}$/.test(photoId)) return null;
  const rows = (await sql()`
    select * from (
      select *, row_number() over (partition by gallery_id order by captured_at asc nulls last, published_at asc, id asc) as position
      from gallery_photos
      where gallery_id = (select gallery_id from gallery_photos where id = ${photoId})
    ) p where id = ${photoId}
  `) as PhotoRow[];
  return rows[0] ? toPhoto(rows[0]) : null;
}

export type PhotoInput = {
  src: string;
  pathname: string;
  width: number;
  height: number;
  blurDataURL: string;
  alt: string;
  caption: string | null;
  place: string | null;
  year: string | null;
  capturedAt: string | null;
};

export async function insertGalleryPhoto(galleryId: string, p: PhotoInput): Promise<string> {
  const id = newGalleryPhotoId();
  await sql()`
    insert into gallery_photos (id, gallery_id, src, pathname, width, height, blur_data_url, alt, caption, place, year, captured_at)
    values (${id}, ${galleryId}, ${p.src}, ${p.pathname}, ${p.width}, ${p.height}, ${p.blurDataURL}, ${p.alt},
            ${p.caption}, ${p.place}, ${p.year}, ${p.capturedAt})
  `;
  return id;
}

/** Replaces image and metadata. Returns the previous Blob pathname, or null if the photo is gone. */
export async function replaceGalleryPhoto(photoId: string, p: PhotoInput): Promise<string | null> {
  const prev = (await sql()`select pathname from gallery_photos where id = ${photoId}`) as { pathname: string }[];
  if (!prev[0]) return null;
  await sql()`
    update gallery_photos set
      src = ${p.src}, pathname = ${p.pathname}, width = ${p.width}, height = ${p.height},
      blur_data_url = ${p.blurDataURL}, alt = ${p.alt}, caption = ${p.caption}, place = ${p.place},
      year = ${p.year}, captured_at = ${p.capturedAt}, updated_at = now()
    where id = ${photoId}
  `;
  return prev[0].pathname;
}

/**
 * Moves a photo into another gallery (a republish from a collection now attached
 * to that gallery). Its favorites and comments go with it; the old gallery
 * forgets it as a cover.
 */
export async function moveGalleryPhoto(photoId: string, toGalleryId: string): Promise<void> {
  const rows = (await sql()`select gallery_id from gallery_photos where id = ${photoId}`) as { gallery_id: string }[];
  const from = rows[0]?.gallery_id;
  if (!from || from === toGalleryId) return;
  await sql()`update gallery_photos set gallery_id = ${toGalleryId}, updated_at = now() where id = ${photoId}`;
  await sql()`
    update galleries set
      cover_photo_id = case when cover_photo_id = ${photoId} then null else cover_photo_id end,
      cover_source = case when cover_photo_id = ${photoId} then null else cover_source end,
      lr_cover_photo_id = case when lr_cover_photo_id = ${photoId} then null else lr_cover_photo_id end
    where id = ${from}
  `;
}

/** Deletes the photo, its favorites and its comments. Returns its Blob pathname, or null if already gone. */
export async function deleteGalleryPhoto(photoId: string): Promise<string | null> {
  const rows = (await sql()`delete from gallery_photos where id = ${photoId} returning pathname`) as {
    pathname: string;
  }[];
  await sql()`delete from comments where photo_id = ${photoId}`;
  return rows[0]?.pathname ?? null;
}

/**
 * Lightroom reported whether a photo has the "cover" keyword (sent with every
 * gallery upload). Most recent choice wins:
 * - keyword on a photo that didn't have it before → that photo becomes the cover;
 * - the same keyworded photo republished → nothing changes (not a new choice);
 * - keyword removed → clears the cover only if the keyword had set it.
 */
export async function reportLightroomCover(galleryId: string, photoId: string, hasKeyword: boolean): Promise<void> {
  if (hasKeyword) {
    await sql()`
      update galleries
      set cover_photo_id = ${photoId}, cover_source = 'lightroom', lr_cover_photo_id = ${photoId}
      where id = ${galleryId} and lr_cover_photo_id is distinct from ${photoId}
    `;
  } else {
    await sql()`
      update galleries set
        cover_photo_id = case when cover_photo_id = ${photoId} and cover_source = 'lightroom' then null else cover_photo_id end,
        cover_source   = case when cover_photo_id = ${photoId} and cover_source = 'lightroom' then null else cover_source end,
        lr_cover_photo_id = null
      where id = ${galleryId} and lr_cover_photo_id = ${photoId}
    `;
  }
}

/** The cover chosen on the admin page (null: use the first photo). The photo must be in the gallery. */
export async function setSiteCover(galleryId: string, photoId: string | null): Promise<boolean> {
  if (photoId === null) {
    await sql()`update galleries set cover_photo_id = null, cover_source = null where id = ${galleryId}`;
    return true;
  }
  const rows = (await sql()`
    update galleries set cover_photo_id = ${photoId}, cover_source = 'site'
    where id = ${galleryId} and exists (select 1 from gallery_photos p where p.id = ${photoId} and p.gallery_id = ${galleryId})
    returning id
  `) as { id: string }[];
  return rows.length > 0;
}

// ── Visitors & favorites ────────────────────────────────────────────────

/** Returns the visitor's id, creating the visitor if this browser has none for the gallery yet. */
export async function ensureVisitor(galleryId: string, visitorId: string | null, ipHash: string | null = null): Promise<string> {
  if (visitorId) {
    const rows = (await sql()`
      update gallery_visitors set last_seen_at = now()
      where id = ${visitorId} and gallery_id = ${galleryId} returning id
    `) as { id: string }[];
    if (rows[0]) return rows[0].id;
  }
  const id = randomToken(20);
  await sql()`insert into gallery_visitors (id, gallery_id, ip_hash) values (${id}, ${galleryId}, ${ipHash})`;
  return id;
}

export async function visitorName(visitorId: string | null): Promise<string | null> {
  if (!visitorId) return null;
  const rows = (await sql()`select name from gallery_visitors where id = ${visitorId}`) as { name: string | null }[];
  return rows[0]?.name ?? null;
}

export async function setVisitorName(visitorId: string, name: string | null): Promise<void> {
  await sql()`update gallery_visitors set name = ${name}, last_seen_at = now() where id = ${visitorId}`;
}

export async function toggleFavorite(photoId: string, visitorId: string, on: boolean, ipHash: string | null = null): Promise<void> {
  if (on) {
    await sql()`
      insert into gallery_favorites (photo_id, visitor_id, ip_hash) values (${photoId}, ${visitorId}, ${ipHash})
      on conflict do nothing
    `;
  } else {
    await sql()`delete from gallery_favorites where photo_id = ${photoId} and visitor_id = ${visitorId}`;
  }
}

export async function recentFavoriteCount(visitorId: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from gallery_favorites
    where visitor_id = ${visitorId} and created_at > now() - interval '10 minutes'
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}

/** Visitors created from this IP in the last 10 minutes (any gallery). */
export async function recentVisitorsFromIp(ipHash: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from gallery_visitors
    where ip_hash = ${ipHash} and created_at > now() - interval '10 minutes'
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}

/** Favorites added from this IP in the last 10 minutes (any gallery). */
export async function recentFavoritesFromIp(ipHash: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from gallery_favorites
    where ip_hash = ${ipHash} and created_at > now() - interval '10 minutes'
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}

export async function recordUnlockFailure(galleryId: string, ipHash: string): Promise<void> {
  await sql()`insert into gallery_unlock_failures (gallery_id, ip_hash) values (${galleryId}, ${ipHash})`;
}

/** Wrong passwords for this gallery from this IP in the last 10 minutes. */
export async function recentUnlockFailures(galleryId: string, ipHash: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from gallery_unlock_failures
    where gallery_id = ${galleryId} and ip_hash = ${ipHash} and created_at > now() - interval '10 minutes'
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}

/** Favorite count per photo, whether this visitor favorited it, and (only if asked) who did. */
export async function favoriteSummary(
  galleryId: string,
  visitorId: string | null,
  withNames: boolean,
): Promise<FavoriteSummary> {
  const rows = (await sql()`
    select p.id as photo_id, f.visitor_id, v.name
    from gallery_photos p
    left join gallery_favorites f on f.photo_id = p.id
    left join gallery_visitors v on v.id = f.visitor_id
    where p.gallery_id = ${galleryId}
    order by f.created_at
  `) as { photo_id: string; visitor_id: string | null; name: string | null }[];
  const out: FavoriteSummary = {};
  for (const r of rows) {
    const entry = (out[r.photo_id] ??= withNames ? { count: 0, mine: false, names: [] } : { count: 0, mine: false });
    if (!r.visitor_id) continue;
    entry.count++;
    if (r.visitor_id === visitorId) entry.mine = true;
    entry.names?.push(r.name || "Someone");
  }
  return out;
}

/** Favorite counts for Lightroom's ratings, keyed by gallery photo id. */
export async function favoriteCounts(photoIds: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = Object.fromEntries(photoIds.map((id) => [id, 0]));
  if (!photoIds.length) return out;
  const rows = (await sql()`
    select photo_id, count(*)::int as n from gallery_favorites where photo_id = any(${photoIds}) group by photo_id
  `) as { photo_id: string; n: number }[];
  for (const r of rows) out[r.photo_id] = r.n;
  return out;
}

// ── Picks ("Send my picks to Manuel") ───────────────────────────────────

/** This visitor's favorites in the gallery, in gallery order. */
export async function visitorFavoriteIds(galleryId: string, visitorId: string): Promise<string[]> {
  const photos = await listGalleryPhotos(galleryId);
  const rows = (await sql()`
    select f.photo_id from gallery_favorites f join gallery_photos p on p.id = f.photo_id
    where f.visitor_id = ${visitorId} and p.gallery_id = ${galleryId}
  `) as { photo_id: string }[];
  const mine = new Set(rows.map((r) => r.photo_id));
  return photos.filter((p) => mine.has(p.id)).map((p) => p.id);
}

export async function recordPicks(galleryId: string, visitorId: string, photoIds: string[]): Promise<void> {
  await sql()`insert into gallery_picks (gallery_id, visitor_id, photo_ids) values (${galleryId}, ${visitorId}, ${photoIds})`;
}

/** Picks this visitor sent in the last hour (limit: 3). */
export async function recentPicksCount(visitorId: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from gallery_picks
    where visitor_id = ${visitorId} and created_at > now() - interval '1 hour'
  `) as { n: number }[];
  return rows[0]?.n ?? 0;
}

// ── Admin ───────────────────────────────────────────────────────────────

export type GallerySummary = Gallery & {
  photos: number;
  favorites: number;
  visitors: number;
  comments: number;
  createdAt: string;
  /** The link-preview cover, or the first photo; null for an empty gallery. */
  cover: { src: string; width: number; height: number; blurDataURL: string } | null;
};

export async function adminGallerySummaries(): Promise<GallerySummary[]> {
  const rows = (await sql()`
    select g.*,
      (select count(*)::int from gallery_photos p where p.gallery_id = g.id) as photos,
      (select count(*)::int from gallery_favorites f join gallery_photos p on p.id = f.photo_id where p.gallery_id = g.id) as favorites,
      (select count(*)::int from gallery_visitors v where v.gallery_id = g.id) as visitors,
      (select count(*)::int from comments c join gallery_photos p on p.id = c.photo_id where p.gallery_id = g.id) as comments,
      c.src as cover_src, c.width as cover_width, c.height as cover_height, c.blur_data_url as cover_blur
    from galleries g
    left join lateral (
      select p.src, p.width, p.height, p.blur_data_url from gallery_photos p
      where p.gallery_id = g.id
      order by (p.id = g.cover_photo_id) desc nulls last, p.captured_at asc nulls last, p.published_at asc, p.id asc
      limit 1
    ) c on true
    order by g.created_at desc
  `) as (GalleryRow & {
    photos: number;
    favorites: number;
    visitors: number;
    comments: number;
    created_at: string | Date;
    cover_src: string | null;
    cover_width: number | null;
    cover_height: number | null;
    cover_blur: string | null;
  })[];
  return rows.map((r) => ({
    ...publicGallery(toGallery(r)),
    photos: r.photos,
    favorites: r.favorites,
    visitors: r.visitors,
    comments: r.comments,
    createdAt: new Date(r.created_at).toISOString(),
    cover: r.cover_src
      ? { src: r.cover_src, width: r.cover_width ?? 1, height: r.cover_height ?? 1, blurDataURL: r.cover_blur ?? "" }
      : null,
  }));
}

export type AdminVisitor = {
  id: string;
  name: string | null;
  favorites: number;
  comments: number;
  lastSeenAt: string;
  /** Last time they sent their picks, and how many photos it had. */
  picksSentAt: string | null;
  picksCount: number | null;
};
export type AdminComment = { id: string; photoId: string; name: string; body: string; createdAt: string; source: string };

export async function adminGalleryDetail(id: string) {
  const gallery = await galleryById(id);
  if (!gallery) return null;
  const [photos, favorites, visitors, comments] = await Promise.all([
    listGalleryPhotos(id),
    favoriteSummary(id, null, true),
    sql()`
      select v.id, v.name, v.last_seen_at,
        (select count(*)::int from gallery_favorites f where f.visitor_id = v.id) as favorites,
        (select count(*)::int from comments c where c.visitor_id = v.id) as comments,
        (select max(k.created_at) from gallery_picks k where k.visitor_id = v.id) as picks_sent_at,
        (select cardinality(k.photo_ids) from gallery_picks k where k.visitor_id = v.id order by k.created_at desc limit 1) as picks_count
      from gallery_visitors v where v.gallery_id = ${id}
      order by v.last_seen_at desc
    ` as unknown as Promise<
      {
        id: string;
        name: string | null;
        last_seen_at: string | Date;
        favorites: number;
        comments: number;
        picks_sent_at: string | Date | null;
        picks_count: number | null;
      }[]
    >,
    sql()`
      select c.id, c.photo_id, c.name, c.body, c.created_at, c.source
      from comments c join gallery_photos p on p.id = c.photo_id
      where p.gallery_id = ${id}
      order by c.created_at
    ` as unknown as Promise<{ id: string; photo_id: string; name: string; body: string; created_at: string | Date; source: string }[]>,
  ]);
  return {
    gallery: publicGallery(gallery),
    photos,
    favorites,
    visitors: visitors.map(
      (v): AdminVisitor => ({
        id: v.id,
        name: v.name,
        favorites: v.favorites,
        comments: v.comments,
        lastSeenAt: new Date(v.last_seen_at).toISOString(),
        picksSentAt: v.picks_sent_at ? new Date(v.picks_sent_at).toISOString() : null,
        picksCount: v.picks_count,
      }),
    ),
    comments: comments.map(
      (c): AdminComment => ({
        id: c.id,
        photoId: c.photo_id,
        name: c.name,
        body: c.body,
        createdAt: new Date(c.created_at).toISOString(),
        source: c.source,
      }),
    ),
  };
}
