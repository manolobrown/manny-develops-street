import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import Image from "next/image";
import Link from "next/link";
import { AdminPage } from "@/components/admin/AdminPage";
import { Badge, EmptyState } from "@/components/admin/bits";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { btn, label, when } from "@/components/admin/ui";
import { listForAdmin, type AdminComment } from "@/lib/comments";
import { photoHref } from "@/lib/photos";
import { getAllPhotosLive } from "@/lib/photos-live";
import { moderate, remove } from "./actions";

export const metadata: Metadata = { title: "Comments" };

const STATUS_TONE: Record<AdminComment["status"], "neutral" | "strong"> = {
  pending: "strong",
  approved: "neutral",
  rejected: "neutral",
};

export default async function AdminCommentsPage() {
  await requireAdmin();
  const comments = await listForAdmin();
  const photos = new Map((await getAllPhotosLive()).map((p) => [p.id, p]));
  const pending = comments.filter((c) => c.status === "pending").length;

  return (
    <AdminPage title="Comments" meta={`${pending} pending · ${comments.length} total · portfolio photos`}>
      {comments.length === 0 && <EmptyState title="No comments yet" />}

      <ul className="m-0 max-w-3xl list-none p-0">
        {comments.map((c) => {
          const photo = photos.get(c.photoId);
          return (
            <li
              key={c.id}
              className={`grid grid-cols-[64px_1fr] gap-4 border-b border-line-hair py-5 ${c.status === "rejected" ? "opacity-50" : ""}`}
            >
              {photo ? (
                <Link href={photoHref(photo)} target="_blank" className="block">
                  <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} sizes="64px" className="h-auto w-16" />
                </Link>
              ) : (
                <span className="block aspect-square w-16 bg-bg-2" />
              )}
              <div className="min-w-0">
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${label} text-ink-3`}>
                  <Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge>
                  {photo ? (
                    <span>
                      {photo.label} · {photo.seriesTitle}
                    </span>
                  ) : (
                    <span>{c.photoId}</span>
                  )}
                  <time dateTime={c.createdAt}>{when(c.createdAt)}</time>
                  {c.source === "lightroom" && <span>via Lightroom</span>}
                </div>
                <p className="m-0 mt-2 font-medium">
                  {c.name}
                  {c.email && <span className="ml-2 font-normal text-ink-3">{c.email}</span>}
                </p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-ink-2">{c.body}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.status !== "approved" && (
                    <form action={moderate}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="status" value="approved" />
                      <button className={btn("primary")}>Approve</button>
                    </form>
                  )}
                  {c.status !== "rejected" && (
                    <form action={moderate}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="status" value="rejected" />
                      <button className={btn("quiet")}>{c.status === "approved" ? "Hide" : "Reject"}</button>
                    </form>
                  )}
                  <ConfirmButton
                    trigger="Delete"
                    triggerClassName={btn("ghost")}
                    title="Delete this comment?"
                    body={`${c.name}’s comment will be deleted for good. Reject it instead to keep a record.`}
                    confirmLabel="Delete comment"
                    action={remove}
                  >
                    <input type="hidden" name="id" value={c.id} />
                  </ConfirmButton>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </AdminPage>
  );
}
