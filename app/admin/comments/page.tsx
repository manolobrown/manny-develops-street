import type { Metadata } from "next";
import Link from "next/link";
import { listForAdmin, type AdminComment } from "@/lib/comments";
import { photoHref } from "@/lib/photos";
import { getAllPhotosLive } from "@/lib/photos-live";
import { moderate, remove } from "./actions";

export const metadata: Metadata = { title: "Comments", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<AdminComment["status"], string> = {
  pending: "bg-accent text-white",
  approved: "border border-current",
  rejected: "opacity-50 border border-current",
};

export default async function AdminCommentsPage() {
  const comments = await listForAdmin();
  const photos = new Map((await getAllPhotosLive()).map((p) => [p.id, p]));
  const pending = comments.filter((c) => c.status === "pending").length;

  const button = "border border-current px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] hover:opacity-70";

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 md:px-6">
      <h1 className="font-serif text-4xl">Comments</h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.08em] opacity-70">
        {pending} pending · {comments.length} total
      </p>

      {comments.length === 0 && <p className="mt-10 opacity-70">No comments yet.</p>}

      <ul className="mt-10 space-y-8">
        {comments.map((c) => {
          const photo = photos.get(c.photoId);
          return (
            <li key={c.id} className="border-t border-current/20 pt-6">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-[0.08em]">
                <span className={`px-2 py-0.5 ${STATUS_STYLE[c.status]}`}>{c.status}</span>
                {photo ? (
                  <Link href={photoHref(photo)} className="underline">
                    {photo.label} · {photo.seriesTitle}
                  </Link>
                ) : (
                  <span>{c.photoId}</span>
                )}
                <time dateTime={c.createdAt} className="opacity-60">
                  {new Date(c.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                </time>
                {c.source === "lightroom" && <span className="opacity-60">via Lightroom</span>}
              </div>
              <p className="mt-3 font-medium">
                {c.name}
                {c.email && <span className="ml-2 font-normal opacity-60">{c.email}</span>}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {c.status !== "approved" && (
                  <form action={moderate}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="status" value="approved" />
                    <button className={button}>Approve</button>
                  </form>
                )}
                {c.status !== "rejected" && (
                  <form action={moderate}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="status" value="rejected" />
                    <button className={button}>{c.status === "approved" ? "Hide" : "Reject"}</button>
                  </form>
                )}
                <form action={remove}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className={`${button} opacity-60`}>Delete</button>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
