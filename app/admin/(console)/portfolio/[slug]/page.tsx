import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/AdminPage";
import { PhotoManager } from "@/components/admin/photos/PhotoManager";
import type { PhotoActions } from "@/components/admin/photos/types";
import { btn, plural } from "@/components/admin/ui";
import { findSeries } from "@/content/series";
import { adminSeriesPhotos } from "@/lib/photos-live";
import {
  deletePortfolioFrames,
  finalizePortfolioUpload,
  revertPortfolioField,
  savePortfolioPhoto,
  setPortfolioPhotosHidden,
} from "../actions";

export async function generateMetadata(props: PageProps<"/admin/portfolio/[slug]">): Promise<Metadata> {
  return { title: findSeries((await props.params).slug)?.title ?? "Series" };
}

export default async function AdminSeriesPage(props: PageProps<"/admin/portfolio/[slug]">) {
  await requireAdmin();
  const { slug } = await props.params;
  const series = findSeries(slug);
  if (!series) notFound();
  const search = await props.searchParams;
  const photos = await adminSeriesPhotos(slug);
  const live = photos.filter((p) => p.source === "lightroom").length;

  // Frame order is the catalogue order (repo frames, then frame numbers), so no reordering here.
  const actions: PhotoActions = {
    save: savePortfolioPhoto,
    revert: revertPortfolioField,
    setHidden: setPortfolioPhotosHidden,
    remove: deletePortfolioFrames,
    finalizeUpload: finalizePortfolioUpload.bind(null, slug),
  };

  return (
    <AdminPage
      back={{ href: "/admin/portfolio", label: "Portfolio" }}
      title={series.title}
      meta={`${series.code} · ${plural(photos.length, "frame")} · ${photos.length - live} in the codebase · ${live} from Lightroom`}
      actions={
        <a href={`/work/${slug}`} target="_blank" rel="noreferrer" className={btn("quiet")}>
          View series ↗
        </a>
      }
    >
      <PhotoManager
        title={series.title}
        initialPhotoId={typeof search.photo === "string" ? search.photo : null}
        actions={actions}
        photos={photos.map((p) => ({
          id: p.id,
          src: p.src,
          width: p.width,
          height: p.height,
          blurDataURL: p.blurDataURL,
          alt: p.alt,
          caption: p.caption,
          place: p.place,
          year: p.year,
          label: p.label,
          hidden: p.hidden,
          edited: p.edited,
          base: "base" in p ? p.base : undefined,
          readOnly: p.source === "repo",
        }))}
      />
    </AdminPage>
  );
}
