/*
 * Groups a gallery's photos into "moments" by gaps in capture time, so a long
 * delivery (260 photos) reads as a sequence of scenes instead of one wall.
 *
 * Capture times come from Lightroom as local wall-clock time and are stored as
 * if they were UTC, so everything here is read and formatted in UTC: 14:10Z
 * means the photo was taken at 2:10 PM where it was shot.
 *
 * Pure: no Next.js or database imports (tested with node --test).
 */

export type Moment<T> = {
  /** 1-based. */
  index: number;
  /** Capture time of the moment's first photo, or null if none has one. */
  startsAt: string | null;
  items: T[];
};

type Captured = { capturedAt?: string | null };

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN);

/** Photos in display order → moments, split wherever consecutive capture times are more than `gapMinutes` apart. */
export function groupIntoMoments<T extends Captured>(items: T[], gapMinutes = 45): Moment<T>[] {
  const gap = gapMinutes * 60_000;
  const moments: Moment<T>[] = [];
  let lastTime = NaN;
  for (const item of items) {
    const t = time(item.capturedAt);
    const current = moments[moments.length - 1];
    const startsNew = !current || (!Number.isNaN(t) && !Number.isNaN(lastTime) && t - lastTime > gap);
    if (startsNew) {
      moments.push({ index: moments.length + 1, startsAt: Number.isNaN(t) ? null : item.capturedAt!, items: [item] });
    } else {
      current.items.push(item);
      if (current.startsAt === null && !Number.isNaN(t)) current.startsAt = item.capturedAt!;
    }
    if (!Number.isNaN(t)) lastTime = t;
  }
  return moments;
}

const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });

/** "2:10 PM" — the wall-clock time a moment started. */
export function momentTime(iso: string | null): string {
  return iso ? timeFmt.format(new Date(iso)) : "";
}

const dayFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const parts = (d: Date) => ({ y: d.getUTCFullYear(), m: d.getUTCMonth(), day: d.getUTCDate() });
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

/** "November 27, 2026", "November 27–28, 2026" or "December 31, 2026 – January 1, 2027"; "" without capture times. */
export function dateRangeLabel(items: Captured[]): string {
  const times = items.map((i) => time(i.capturedAt)).filter((t) => !Number.isNaN(t));
  if (times.length === 0) return "";
  const first = new Date(Math.min(...times));
  const last = new Date(Math.max(...times));
  const a = parts(first);
  const b = parts(last);
  if (a.y === b.y && a.m === b.m && a.day === b.day) return dayFmt.format(first);
  if (a.y === b.y && a.m === b.m) return `${monthName.format(first)} ${a.day}–${b.day}, ${a.y}`;
  return `${dayFmt.format(first)} – ${dayFmt.format(last)}`;
}
