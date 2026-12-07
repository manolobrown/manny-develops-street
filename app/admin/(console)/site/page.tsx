import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import { AdminPage } from "@/components/admin/AdminPage";
import { SiteContentForm } from "@/components/admin/SiteContentForm";
import { getSiteContentFresh } from "@/lib/site-content";
import { DEFAULT_CONTENT } from "@/lib/site-content-defaults";
import { finalizeHeadshotUpload, resetHeadshot, saveSite } from "./actions";

export const metadata: Metadata = { title: "Site" };

export default async function AdminSitePage() {
  await requireAdmin();
  const { content, updatedAt } = await getSiteContentFresh();
  return (
    <AdminPage title="Site" meta="About page · contact & social · search">
      <SiteContentForm
        content={content}
        defaults={DEFAULT_CONTENT}
        updatedAt={updatedAt}
        actions={{ save: saveSite, finalizeHeadshot: finalizeHeadshotUpload, resetHeadshot }}
      />
    </AdminPage>
  );
}
