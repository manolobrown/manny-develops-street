# Lightroom Classic publish plugin

`MannyDevelops.lrplugin` adds **mannydevelops.com** as a Publish Service in Lightroom Classic. Publish a photo into a series, edit it and republish, remove it, and read or reply to comments, all from Lightroom.

## Install

1. In Lightroom Classic, choose **File → Plug-in Manager… → Add**.
2. Select the `lightroom/MannyDevelops.lrplugin` folder from this repo and click **Done**.
3. In the Library module's **Publish Services** panel (left side), click **Set Up…** next to **mannydevelops.com**.
4. Fill in the dialog:
   - **Site URL:** `https://www.mannydevelops.com`. Use a preview deployment URL to test first.
   - **API token:** the value of `LR_PUBLISH_TOKEN`. It's in `.env.local`, or in the Vercel project's environment variables. The token is saved in your macOS keychain, not in Lightroom's settings.
   - Click **Test connection**. It should say "Connected. 6 series available."
5. Click **Save**.

## Publish

- Each collection under the service is **one series**. A default "After Dark" collection is created for you. To add another, right-click the service and choose **Create Published Collection…**, then pick the **Series**. A collection named like a series, such as "Steam City", selects that series for you.
- Drag photos into a collection and click **Publish**. Each photo is added to the series after its existing frames, with the next frame number (for example `ADK·10`). Its page is `/work/after-dark/adk-10`.
- Frame numbers are never reused. If `ADK·10` is removed, the next photo becomes `ADK·11`.

### What is sent

| Lightroom | Site |
|---|---|
| Title (or Caption if there's no title) | Alt text (description for screen readers and search) |
| Caption | Caption shown under the photo |
| City, Country | Place |
| Capture date | Year |

The image is a sRGB JPEG, at most 2560 px on the long edge, quality at most 90. It keeps copyright metadata only, so **no GPS or location data**. The site rejects files over 4.4 MB; lower the quality in the service settings if that happens.

## Edit, remove

- **Republish:** edits in Develop, or changes to Title, Caption, location or capture date, move a photo to *Modified Photos to Re-Publish*. Click **Publish** to replace it on the site. The frame keeps its number and URL.
- **Remove:** remove the photo from the collection and click **Publish**. It's deleted from the site.
- **Delete a collection:** this removes all of its frames from the site.
- A frame can't move to another series. To move it, remove it from one collection and publish it in the other; it gets a new number.

## Comments

- Approved comments from the site appear in the **Comments** panel (right side of the Library module) for a published photo. Lightroom refreshes them when you publish, or when you right-click the service and choose **Refresh comments**.
- A comment typed in that panel is posted to the site under your name and shows immediately, without approval.
- Visitors' comments are still approved at `/admin/comments` or from the email links. Lightroom only shows ones that are already approved.

Photos already in the repo (`content/series.ts`) aren't managed by the plugin. Their comments are only on the site and in `/admin/comments`.

## Troubleshooting

- **"The API token was rejected":** paste the token again in the service settings. To edit them, double-click the service name.
- **"This collection has no series":** right-click the collection, choose **Edit Collection…**, and pick a series. If the menu is empty, click **Test connection** in the service settings first.
- **Plug-in errors:** File → Plug-in Manager shows the plugin's status and any load errors.

## How it works

The plugin calls the site's `/api/lr/*` routes (`app/api/lr/`) with `Authorization: Bearer <LR_PUBLISH_TOKEN>`. Images are stored in Vercel Blob, and frame records are in the `photos` table in Neon Postgres. Uploaded frames are merged with the repo's frames in `lib/photos-live.ts`.
