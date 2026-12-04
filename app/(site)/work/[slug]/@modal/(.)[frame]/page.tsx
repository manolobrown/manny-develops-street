import { notFound } from "next/navigation";
import { Viewer } from "@/components/photo/Viewer";
import { findSeries } from "@/content/series";
import { getAllPhotosLive, getSeriesPhotosLive } from "@/lib/photos-live";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllPhotosLive()).map((p) => ({ slug: p.seriesSlug, frame: p.id }));
}

export default async function FrameModal(props: PageProps<"/work/[slug]/[frame]">) {
  const { slug, frame } = await props.params;
  const series = findSeries(slug);
  const photos = await getSeriesPhotosLive(slug);
  const index = photos.findIndex((p) => p.id === frame);
  if (!series || index === -1) notFound();

  return <Viewer mode="modal" basePath={`/work/${slug}`} title={series.title} photos={photos} index={index} />;
}
