import "server-only";
import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";
import { SITE } from "@/lib/site";
import { DEFAULT_CONTENT, diffContent, mergeContent, type SiteContent } from "@/lib/site-content-defaults";

/*
 * The editable site copy (/admin/site), cached across requests and
 * invalidated by tag when it's saved. If the database can't be reached
 * (a build without DATABASE_URL, an outage), pages get the defaults: the
 * site never fails to render because of this.
 */

export const SITE_CONTENT_TAG = "site-content";

const read = unstable_cache(
  async () => {
    const rows = (await sql()`select value from site_settings where key = 'content'`) as { value: unknown }[];
    return rows[0]?.value ?? null;
  },
  ["site-content"],
  { tags: [SITE_CONTENT_TAG] },
);

export async function getSiteContent(): Promise<SiteContent> {
  if (!process.env.DATABASE_URL) return DEFAULT_CONTENT;
  try {
    return mergeContent(await read());
  } catch (err) {
    console.error("[site-content] using defaults:", err);
    return DEFAULT_CONTENT;
  }
}

/** The admin reads uncached: it must show what's stored right now. */
export async function getSiteContentFresh(): Promise<{ content: SiteContent; updatedAt: string | null }> {
  const rows = (await sql()`select value, updated_at from site_settings where key = 'content'`) as {
    value: unknown;
    updated_at: string | Date;
  }[];
  return { content: mergeContent(rows[0]?.value ?? null), updatedAt: rows[0] ? new Date(rows[0].updated_at).toISOString() : null };
}

/** Stores only what differs from the defaults, so a later change to a default still reaches unedited fields. */
export async function saveSiteContent(content: SiteContent): Promise<void> {
  const value = JSON.stringify(diffContent(content));
  await sql()`
    insert into site_settings (key, value) values ('content', ${value}::jsonb)
    on conflict (key) do update set value = excluded.value, updated_at = now()
  `;
}

/** schema.org Person for JSON-LD, with the current Instagram link. */
export async function getPerson() {
  const { contact } = await getSiteContent();
  return {
    "@type": "Person",
    name: "Manuel Peña",
    jobTitle: "Street photographer",
    url: SITE,
    sameAs: [contact.instagram],
    address: { "@type": "PostalAddress", addressLocality: "New York", addressRegion: "NY", addressCountry: "US" },
  } as const;
}
