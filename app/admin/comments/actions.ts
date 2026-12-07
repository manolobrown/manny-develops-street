"use server";

import { revalidatePath } from "next/cache";
import { deleteComment, setStatus, UUID_RE, type CommentStatus } from "@/lib/comments";

// Only reachable behind the /admin Basic Auth in proxy.ts; server actions post
// to the page's own URL, so the same check covers them.

export async function moderate(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as CommentStatus;
  if (!UUID_RE.test(id) || !["pending", "approved", "rejected"].includes(status)) return;
  await setStatus(id, status);
  revalidatePath("/admin/comments");
}

export async function remove(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) return;
  await deleteComment(id);
  revalidatePath("/admin/comments");
}
