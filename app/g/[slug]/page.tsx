import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryCover } from "@/components/gallery/GalleryCover";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { GalleryStateProvider } from "@/components/gallery/GalleryState";
import { BackToTop, GalleryToolbar } from "@/components/gallery/GalleryToolbar";
import { NamePrompt } from "@/components/gallery/NamePrompt";
import { PasswordGate } from "@/components/gallery/PasswordGate";
import { loadGallery } from "@/lib/galleries/access";
import { favoriteSummary, galleryBySlug, listGalleryPhotos, visitorName } from "@/lib/galleries/db";
import { galleryMetadata } from "@/lib/galleries/metadata";
import { dateRangeLabel } from "@/lib/galleries/moments";

export async function generateMetadata(props: PageProps<"/g/[slug]">): Promise<Metadata> {
  const gallery = await galleryBySlug((await props.params).slug);
  if (!gallery) return { title: "Not found" };
  if (gallery.hasPassword) return galleryMetadata(gallery, undefined);
  const photos = await listGalleryPhotos(gallery.id);
  // The cover chosen in Lightroom (keyword "cover"), else the first photo.
  return galleryMetadata(gallery, photos.find((p) => p.id === gallery.coverPhotoId) ?? photos[0]);
}

export default async function GalleryPage(props: PageProps<"/g/[slug]">) {
  const { slug } = await props.params;
  const result = await loadGallery(slug);
  if (!result) notFound();
  if ("locked" in result) return <PasswordGate slug={slug} title={result.locked.title} />;

  const { gallery, visitorId } = result;
  const [photos, favorites, name] = await Promise.all([
    listGalleryPhotos(gallery.id),
    favoriteSummary(gallery.id, visitorId, gallery.showNames),
    visitorName(visitorId),
  ]);
  // The cover chosen in Lightroom or on the admin page, else the first photo.
  const cover = photos.find((p) => p.id === gallery.coverPhotoId) ?? photos[0];

  return (
    <GalleryStateProvider
      slug={slug}
      showNames={gallery.showNames}
      allowDownloads={gallery.allowDownloads}
      initialFavorites={favorites}
      initialName={name}
    >
      <main>
        <GalleryCover
          photo={cover && { id: cover.id, src: cover.src, blurDataURL: cover.blurDataURL, alt: cover.alt }}
          title={gallery.title}
          description={gallery.description}
          dateLabel={dateRangeLabel(photos)}
          count={photos.length}
        />
        <GalleryToolbar title={gallery.title} total={photos.length} />
        <GalleryGrid
          photos={photos.map((p) => ({
            id: p.id,
            src: p.src,
            width: p.width,
            height: p.height,
            blurDataURL: p.blurDataURL,
            alt: p.alt,
            position: p.position,
            capturedAt: p.capturedAt,
          }))}
        />
        <footer className="border-t border-line-soft px-pad py-8 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
          Shared privately by Manuel Peña · Please don&apos;t repost without asking
        </footer>
      </main>
      <BackToTop />
      <NamePrompt />
    </GalleryStateProvider>
  );
}
