"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { redactGalleryPath } from "@/lib/galleries/redact";

/** Shared-gallery links are secret: report them as /g/[gallery] so the slug never leaves the site. */
export function redactGalleryUrl(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: redactGalleryPath(event.url) };
}

export function VercelAnalytics() {
  return <Analytics beforeSend={redactGalleryUrl} />;
}
