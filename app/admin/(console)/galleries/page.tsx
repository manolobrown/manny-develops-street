import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminPage } from "@/components/admin/AdminPage";
import { EmptyState, Notice } from "@/components/admin/bits";
import { GalleryCard } from "@/components/admin/GalleryCard";
import { NewGalleryButton } from "@/components/admin/NewGalleryButton";
import { plural } from "@/components/admin/ui";
import { adminGallerySummaries } from "@/lib/galleries/db";

export const metadata: Metadata = { title: "Galleries" };

export default async function AdminGalleriesPage(props: PageProps<"/admin/galleries">) {
  await requireAdmin();
  const galleries = await adminGallerySummaries();
  const deleted = (await props.searchParams).deleted === "1";
  const photos = galleries.reduce((n, g) => n + g.photos, 0);

  return (
    <AdminPage
      title="Galleries"
      meta={`${plural(galleries.length, "gallery", "galleries")} · ${plural(photos, "photo")} · private, shared by link`}
      actions={<NewGalleryButton />}
    >
      {deleted && <Notice>Gallery deleted. If its collection is still in Lightroom, delete it there too.</Notice>}

      {galleries.length === 0 ? (
        <EmptyState title="No galleries yet">
          Choose New gallery to make one here, or in Lightroom make a published collection and choose “Shared gallery”.
        </EmptyState>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-x-5 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {galleries.map((g) => (
            <GalleryCard key={g.id} gallery={g} />
          ))}
        </ul>
      )}
    </AdminPage>
  );
}
