import { galleryById, insertGalleryPhoto, reportLightroomCover } from "@/lib/galleries/db";
import { parsePhotoFields, photoUrl } from "@/lib/galleries/lr";
import { formFields, imageInfo, jsonError, readImageUpload, removeImage, requireToken, storeImage } from "@/lib/lr";
import { randomToken } from "@/lib/galleries/tokens";
import { withLrLog } from "@/lib/lr-log";

/** Publish a photo into a shared gallery. */
async function post(request: Request, ctx: RouteContext<"/api/lr/galleries/[id]/photos">) {
  const denied = requireToken(request);
  if (denied) return denied;
  const gallery = await galleryById((await ctx.params).id);
  if (!gallery) return jsonError("not_found", 404, "That gallery isn't on the site. Publish the collection again to recreate it.");

  const upload = await readImageUpload(request);
  if (upload instanceof Response) return upload;
  const fields = parsePhotoFields(formFields(upload.form), gallery.title);
  if (typeof fields === "string") return jsonError("bad_request", 400, fields);
  const info = await imageInfo(upload.file);
  if (!info) return jsonError("bad_image", 400, "The upload isn't a readable JPEG.");

  // Blob paths use the gallery id and a random name, never the secret slug.
  const blob = await storeImage(`galleries/${gallery.id}`, randomToken(10), upload.file);
  const { cover, ...photoFields } = fields;
  try {
    const id = await insertGalleryPhoto(gallery.id, {
      ...photoFields,
      src: blob.url,
      pathname: blob.pathname,
      width: info.width,
      height: info.height,
      blurDataURL: info.blurDataURL,
    });
    if (cover !== undefined) await reportLightroomCover(gallery.id, id, cover);
    return Response.json({ id, url: photoUrl(gallery.slug, id), src: blob.url }, { status: 201 });
  } catch (err) {
    await removeImage(blob.pathname);
    throw err;
  }
}

// Every call is recorded for /admin/lightroom.
export const POST = withLrLog("gallery-photo.publish", post);
