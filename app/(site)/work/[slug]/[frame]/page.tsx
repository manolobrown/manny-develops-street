import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Viewer } from "@/components/photo/Viewer";
import { JsonLd } from "@/components/seo/JsonLd";
import { findSeries } from "@/content/series";
import { photoHref } from "@/lib/photos";
import { absoluteSrc, findPhotoLive, getAllPhotosLive, getSeriesPhotosLive } from "@/lib/photos-live";
import { SITE } from "@/lib/site";
import { getPerson } from "@/lib/site-content";

// Frames published from Lightroom after a build render on first request,
// and uploads revalidate these pages; the hour is a safety net.
export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllPhotosLive()).map((p) => ({ slug: p.seriesSlug, frame: p.id }));
}

export async function generateMetadata(props: PageProps<"/work/[slug]/[frame]">): Promise<Metadata> {
  const { slug, frame } = await props.params;
  const series = findSeries(slug);
  const photo = await findPhotoLive(slug, frame);
  if (!series || !photo) return { title: "Frame not found" };
  const title = `${photo.label} · ${series.title}`;
  return {
    title,
    description: photo.alt,
    alternates: { canonical: photoHref(photo) },
    openGraph: {
      title,
      description: photo.alt,
      images: [{ url: photo.src, width: photo.width, height: photo.height, alt: photo.alt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: photo.alt,
      images: [{ url: photo.src, alt: photo.alt }],
    },
  };
}

export default async function FramePage(props: PageProps<"/work/[slug]/[frame]">) {
  const person = await getPerson();
  const { slug, frame } = await props.params;
  const series = findSeries(slug);
  const photos = await getSeriesPhotosLive(slug);
  const index = photos.findIndex((p) => p.id === frame);
  if (!series || index === -1) notFound();
  const photo = photos[index];

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Photograph",
          name: `${photo.label} · ${series.title}`,
          description: photo.alt,
          image: absoluteSrc(photo.src, SITE),
          url: `${SITE}${photoHref(photo)}`,
          creator: person,
          isPartOf: { "@type": "CreativeWorkSeries", name: series.title, url: `${SITE}/work/${slug}` },
        }}
      />
      <h1 className="sr-only">
        {series.title}, {photo.label}
      </h1>
      <Viewer mode="page" basePath={`/work/${slug}`} title={series.title} photos={photos} index={index} />
    </>
  );
}
