/*
 * Site copy that can be edited in /admin/site. The defaults are the text the
 * pages had before it became editable, so nothing changes until an edit is
 * saved. Stored edits (site_settings, key "content") are merged over these
 * one field at a time. Pure: unit-tested in site-content-defaults.test.ts.
 */

export type Headshot = { src: string; width: number; height: number; blurDataURL?: string };

export type SiteContent = {
  about: {
    lede: string;
    statementLead: string;
    statement: string;
    bio: string;
    headshot: Headshot;
    headshotCaption: string;
  };
  contact: {
    email: string;
    editorialEmail: string;
    location: string;
    instagram: string;
  };
  seo: {
    description: string;
    aboutDescription: string;
  };
};

export const DEFAULT_CONTENT: SiteContent = {
  about: {
    lede: "Brooklyn-born, Manhattan-based. Day job in tech, photographer every other waking hour since 2016.",
    statementLead: "I photograph what's already there.",
    statement:
      "On the street, that means six ongoing series picked one neighborhood at a time, shot at the hour when something specific happens — a train line, a season, an hour of night — and staying there until something honest shows up.",
    bio: "Manuel Peña (b. 1979) is a New York street & documentary photographer. His goal is to tell stories using light, shadow, composition and color. He has only one rule: shoot anything that interests you and the pieces will fall into place.",
    headshot: { src: "/images/headshot.jpg", width: 1420, height: 1420 },
    headshotCaption: "Self-portrait · NYC · Aug 2024",
  },
  contact: {
    email: "hi@mannydevelops.com",
    editorialEmail: "editorial@mannydevelops.com",
    location: "Manhattan, NYC",
    instagram: "https://instagram.com/manolobrown",
  },
  seo: {
    description: "New York street photography — six ongoing series, an annual zine, prints and presets from the street.",
    aboutDescription: "Manuel Peña is a New York street photographer working in six ongoing series.",
  },
};

export type Section = keyof SiteContent;

/** Limits per text field; the admin form and the server both use them. */
export const LIMITS: Record<string, number> = {
  lede: 300,
  statementLead: 160,
  statement: 1500,
  bio: 1500,
  headshotCaption: 120,
  email: 200,
  editorialEmail: 200,
  location: 80,
  instagram: 200,
  description: 200,
  aboutDescription: 200,
};

const isHeadshot = (v: unknown): v is Headshot =>
  !!v &&
  typeof v === "object" &&
  typeof (v as Headshot).src === "string" &&
  /^(\/images\/|https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/site\/)/.test((v as Headshot).src) &&
  Number.isFinite((v as Headshot).width) &&
  Number.isFinite((v as Headshot).height);

/**
 * Stored edits over the defaults. Only known fields with the right type count;
 * an empty string means "not set". Anything else is ignored, so a bad row can
 * never break a page.
 */
export function mergeContent(stored: unknown, defaults: SiteContent = DEFAULT_CONTENT): SiteContent {
  const out = structuredClone(defaults);
  if (!stored || typeof stored !== "object") return out;
  for (const section of Object.keys(defaults) as Section[]) {
    const src = (stored as Record<string, unknown>)[section];
    if (!src || typeof src !== "object") continue;
    const target = out[section] as Record<string, unknown>;
    for (const [key, value] of Object.entries(src as Record<string, unknown>)) {
      if (!(key in target)) continue;
      if (key === "headshot") {
        if (isHeadshot(value)) target[key] = value;
      } else if (typeof value === "string" && value.trim()) {
        target[key] = value.trim().slice(0, LIMITS[key] ?? 2000);
      }
    }
  }
  return out;
}

/** Only the fields that differ from the defaults: what gets stored. */
export function diffContent(content: SiteContent, defaults: SiteContent = DEFAULT_CONTENT): Partial<Record<Section, Record<string, unknown>>> {
  const out: Partial<Record<Section, Record<string, unknown>>> = {};
  for (const section of Object.keys(defaults) as Section[]) {
    const d = defaults[section] as Record<string, unknown>;
    const c = content[section] as Record<string, unknown>;
    for (const key of Object.keys(d)) {
      if (JSON.stringify(c[key]) !== JSON.stringify(d[key])) (out[section] ??= {})[key] = c[key];
    }
  }
  return out;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const INSTAGRAM_RE = /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/;
