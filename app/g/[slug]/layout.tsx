import type { Metadata } from "next";

// Shared galleries are private to whoever has the link: never indexed or followed.
// (next.config.ts also sends X-Robots-Tag, and robots.txt disallows /g/.)
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function GalleryLayout({ children }: LayoutProps<"/g/[slug]">) {
  return children;
}
