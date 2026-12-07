import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryStateProvider } from "@/components/gallery/GalleryState";
import { GalleryViewer } from "@/components/gallery/GalleryViewer";
import { NamePrompt } from "@/components/gallery/NamePrompt";
import { PasswordGate } from "@/components/gallery/PasswordGate";
import { loadGallery } from "@/lib/galleries/access";
import { favoriteSummary, galleryBySlug, listGalleryPhotos, visitorName } from "@/lib/galleries/db";
import { galleryMetadata } from "@/lib/galleries/metadata";

const pad = (n: number) => String(n).padStart(2, "0");

export async function generateMetadata(props: PageProps<"/g/[slug]/[photoId]">): Promise<Metadata> {
  const { slug, photoId } = await props.params;
  const gallery = await galleryBySlug(slug);
  if (!gallery) return { title: "Not found" };
  if (gallery.hasPassword) return galleryMetadata(gallery, undefined);
  const photo = (await listGalleryPhotos(gallery.id)).find((p) => p.id === photoId);
  return galleryMetadata(gallery, photo, photo ? `${pad(photo.position)} · ${gallery.title}` : gallery.title);
}

export default async function GalleryPhotoPage(props: PageProps<"/g/[slug]/[photoId]">) {
  const { slug, photoId } = await props.params;
  const result = await loadGallery(slug);
  if (!result) notFound();
  if ("locked" in result) return <PasswordGate slug={slug} title={result.locked.title} />;

  const { gallery, visitorId } = result;
  const [photos, favorites, name] = await Promise.all([
    listGalleryPhotos(gallery.id),
    favoriteSummary(gallery.id, visitorId, gallery.showNames),
    visitorName(visitorId),
  ]);
  const index = photos.findIndex((p) => p.id === photoId);
  if (index === -1) notFound();

  return (
    <GalleryStateProvider
      slug={slug}
      showNames={gallery.showNames}
      allowDownloads={gallery.allowDownloads}
      initialFavorites={favorites}
      initialName={name}
    >
      <h1 className="sr-only">
        {gallery.title}, photo {index + 1}
      </h1>
      <GalleryViewer
        title={gallery.title}
        index={index}
        photos={photos.map((p) => ({
          id: p.id,
          label: pad(p.position),
          src: p.src,
          width: p.width,
          height: p.height,
          blurDataURL: p.blurDataURL,
          alt: p.alt,
          caption: p.caption,
          place: p.place,
          year: p.year,
        }))}
      />
      <NamePrompt />
    </GalleryStateProvider>
  );
}
