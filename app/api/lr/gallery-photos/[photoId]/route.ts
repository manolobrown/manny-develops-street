import { deleteGalleryPhoto, galleryById, galleryPhoto, moveGalleryPhoto, replaceGalleryPhoto, reportLightroomCover } from "@/lib/galleries/db";
import { parsePhotoFields, photoUrl } from "@/lib/galleries/lr";
import { randomToken } from "@/lib/galleries/tokens";
import { formFields, imageInfo, jsonError, readImageUpload, removeImage, requireToken, storeImage } from "@/lib/lr";
import { withLrLog } from "@/lib/lr-log";

type Ctx = RouteContext<"/api/lr/gallery-photos/[photoId]">;

/** Which gallery a photo is in (the plugin uses it to re-attach a collection to its gallery). */
export async function GET(request: Request, ctx: Ctx) {
  const denied = requireToken(request);
  if (denied) return denied;
  const photo = await galleryPhoto((await ctx.params).photoId, { includeHidden: true });
  if (!photo) return jsonError("not_found", 404, "That photo isn't on the site.");
  const gallery = (await galleryById(photo.galleryId))!;
  return Response.json({ id: photo.id, galleryId: gallery.id, url: photoUrl(gallery.slug, photo.id) });
}

/** Republish: replace a gallery photo's image and metadata (POST: LrHttp sends multipart only by POST). */
async function post(request: Request, ctx: Ctx) {
  const denied = requireToken(request);
  if (denied) return denied;
  const { photoId } = await ctx.params;
  const existing = await galleryPhoto(photoId, { includeHidden: true });
  if (!existing) return jsonError("not_found", 404, `Photo ${photoId} isn't on the site any more.`);
  const upload = await readImageUpload(request);
  if (upload instanceof Response) return upload;

  // The collection's gallery, sent by the plugin: if the photo is in another one
  // (an earlier publish lost track of its gallery), move it there.
  const target = String(upload.form.get("galleryId") ?? "").trim();
  let gallery = (await galleryById(existing.galleryId))!;
  let moveTo: string | null = null;
  if (target && target !== gallery.id) {
    const to = /^[0-9a-f-]{36}$/i.test(target) ? await galleryById(target) : null;
    if (!to) return jsonError("not_found", 404, "That gallery isn't on the site.");
    gallery = to;
    moveTo = to.id;
  }
  const fields = parsePhotoFields(formFields(upload.form), gallery.title);
  if (typeof fields === "string") return jsonError("bad_request", 400, fields);
  const info = await imageInfo(upload.file);
  if (!info) return jsonError("bad_image", 400, "The upload isn't a readable JPEG.");

  if (moveTo) await moveGalleryPhoto(photoId, moveTo);
  const blob = await storeImage(`galleries/${gallery.id}`, randomToken(10), upload.file);
  const { cover, ...photoFields } = fields;
  const previous = await replaceGalleryPhoto(photoId, {
    ...photoFields,
    src: blob.url,
    pathname: blob.pathname,
    width: info.width,
    height: info.height,
    blurDataURL: info.blurDataURL,
  });
  if (previous) await removeImage(previous);
  if (cover !== undefined) await reportLightroomCover(gallery.id, photoId, cover);
  return Response.json({ id: photoId, url: photoUrl(gallery.slug, photoId), src: blob.url });
}

/** Remove a photo from its gallery (and its favorites and comments). */
async function remove(request: Request, ctx: Ctx) {
  const denied = requireToken(request);
  if (denied) return denied;
  const { photoId } = await ctx.params;
  const pathname = await deleteGalleryPhoto(photoId);
  if (pathname) await removeImage(pathname);
  return Response.json({ ok: true, id: photoId, existed: !!pathname });
}

// Every call is recorded for /admin/lightroom.
export const POST = withLrLog("gallery-photo.republish", post);
export const DELETE = withLrLog("gallery-photo.delete", remove);
