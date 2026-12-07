"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { redactGalleryPath } from "@/lib/galleries/redact";

/** Shared-gallery links are secret: report them as /g/[gallery] so the slug never leaves the site. */
export function redactGalleryUrl(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: redactGalleryPath(event.url) };
}

export function VercelAnalytics() {
  return <Analytics beforeSend={redactGalleryUrl} />;
}

/** Speed Insights reports page URLs too, so it gets the same redaction. */
export function VercelSpeedInsights() {
  return <SpeedInsights beforeSend={(event) => ({ ...event, url: redactGalleryPath(event.url) })} />;
}
