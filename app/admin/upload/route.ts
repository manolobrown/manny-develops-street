import { requireAdminApi } from "@/lib/admin/auth";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { STAGING_PREFIX } from "@/lib/admin/upload-rules";

/**
 * Issues Blob client-upload tokens for the admin's drag-and-drop upload.
 * Files go from the browser straight to Blob (no 4.5 MB function limit) into
 * a staging folder; finalizeUpload (app/admin/galleries/actions.ts) then
 * resizes them and files them in the gallery or series.
 * Signed-in admins only (requireAdminApi).
 */
export async function POST(request: Request) {
  const denied = await requireAdminApi(request);
  if (denied) return denied;
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(`${STAGING_PREFIX}/`)) throw new Error("Uploads go to the staging folder.");
        return {
          allowedContentTypes: ["image/jpeg", "image/png", "image/webp", "image/tiff"],
          maximumSizeInBytes: 80 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      // No onUploadCompleted: the browser calls finalizeUpload itself, which
      // also works on localhost where Blob can't call back.
    });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Upload refused" }, { status: 400 });
  }
}
