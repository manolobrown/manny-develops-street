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

## Collection types

Each published collection is either a **Portfolio series** or a **Shared gallery**:

- A new collection starts with no type, and Lightroom won't publish it until you choose one. To set it, right-click the collection and choose **Edit Collection…**. This way client photos can't end up in the portfolio by accident.
- Once a collection has published photos, its type is locked. To switch, make a new collection.
- Collections created before galleries existed are portfolio series.

## Shared galleries

A shared gallery is a private set of photos at its own link, for friends, family or clients. It never appears in the portfolio, sitemap or search engines.

In the collection settings (**Edit Collection…**):

| Setting | What it does |
|---|---|
| **Title**, **Description** | Shown at the top of the gallery. |
| **Allow free downloads** | Adds a Download button to every photo. Off by default. |
| **Show visitors who favorited each photo** | On: visitors see names under each photo ("Ana, Mom"). Off: they only see the count. You always see names in `/admin/galleries`. |
| **Password** | Optional. Changing or removing it asks everyone, including people already in, for the new one. Publishing with the same password changes nothing. |
| **Link** | The gallery's address, available after the first publish. Copy it from here or from `/admin/galleries`. |
| **New link** | Replaces the address, and the old one stops working. Favorites and comments are kept; send the new link to whoever should keep access. |

Changes to these settings reach the site when you save them, without republishing.

**Cover photo:** add the keyword `cover` to one photo in the collection and publish. It becomes the photo shown when the gallery link is shared (galleries without a password only). Move the keyword to another photo and publish to change it; with no `cover` keyword, the first photo is used. The keyword isn't included in the published files.

What visitors can do:
- **Favorite:** tap ♡. They can add a name once; anyone who doesn't is shown as "Someone".
- **Comment:** comments appear straight away, and you get an email for each one.
- **Download:** only when downloads are allowed.

What you see:
- `/admin/galleries` lists every gallery with its favorites (names included), comments and visitors.
- In Lightroom, gallery comments show in the **Comments** panel and favorite counts show as likes.
- Photos are ordered by capture time.
- Deleting the collection deletes the gallery, including its favorites and comments.

## Publish

- To add a collection, right-click the service and choose **Create Published Collection…**. Set **Type** to *Portfolio series*, then pick the **Series**. A collection named like a series, such as "Steam City", selects that series for you. The default "After Dark" collection also needs its type set once.
- Drag photos into a collection and click **Publish**. Each photo is added to the series after its existing frames, with the next frame number (for example `ADK·10`). Its page is `/work/after-dark/adk-10`.
- Frame numbers are never reused. If `ADK·10` is removed, the next photo becomes `ADK·11`.

### What is sent

| Lightroom | Site |
|---|---|
| Title (or Caption if there's no title) | Alt text (description for screen readers and search) |
| Caption | Caption shown under the photo |
| City, Country | Place |
| Capture date | Year |

The image is a sRGB JPEG, 2560 px on the long edge (smaller originals aren't enlarged), quality at most 90. The plugin sets this size itself, whatever the service's Image Sizing says. It keeps copyright metadata only, so **no GPS or location data**. The site rejects files over 4.4 MB; lower the quality in the service settings if that happens.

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

## Testing the plugin

`lightroom/test/harness.lua` runs the plugin's own Lua code against a running site, with stand-ins for Lightroom's modules.

```bash
npm run dev   # in another terminal
lua lightroom/test/harness.lua lightroom/MannyDevelops.lrplugin http://localhost:3000 "$LR_PUBLISH_TOKEN" a.jpg b.jpg
```

It can't test Lightroom itself, such as the dialogs, the keychain or catalog writes; for those, publish a test collection in Lightroom Classic.

The site's database is shared with production, so a harness run uses up portfolio frame numbers (for example `ADK·10–12`). Delete its leftovers before publishing for real, or accept the gap in numbering.

## How it works

The plugin calls the site's `/api/lr/*` routes (`app/api/lr/`) with `Authorization: Bearer <LR_PUBLISH_TOKEN>`. Images are stored in Vercel Blob, and frame records are in the `photos` table in Neon Postgres. Uploaded frames are merged with the repo's frames in `lib/photos-live.ts`.
