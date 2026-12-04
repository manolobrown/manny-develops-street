"use server";

import { revalidatePath } from "next/cache";
import { deleteComment, UUID_RE } from "@/lib/comments";

// Behind the /admin Basic Auth in proxy.ts (server actions post to the page URL).

export async function deleteGalleryComment(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const galleryId = String(formData.get("galleryId") ?? "");
  if (!UUID_RE.test(id) || !UUID_RE.test(galleryId)) return;
  await deleteComment(id);
  revalidatePath(`/admin/galleries/${galleryId}`);
}
