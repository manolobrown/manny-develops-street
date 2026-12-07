"use server";

import { requireAdmin } from "@/lib/admin/auth";
import { revalidatePath } from "next/cache";
import { deleteComment, setStatus, UUID_RE, type CommentStatus } from "@/lib/comments";

// Every action checks the admin session itself (requireAdmin): proxy.ts only
// looks for a session cookie.

export async function moderate(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as CommentStatus;
  if (!UUID_RE.test(id) || !["pending", "approved", "rejected"].includes(status)) return;
  await setStatus(id, status);
  revalidatePath("/admin/comments");
}

export async function remove(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) return;
  await deleteComment(id);
  revalidatePath("/admin/comments");
}
