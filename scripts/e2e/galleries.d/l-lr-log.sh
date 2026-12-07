# Part L: every authenticated Lightroom call is logged for /admin/lightroom.
# Sourced by galleries.sh. The run's log rows are deleted in its cleanup.

echo "L. Lightroom activity log"
G=$(new_gallery '{"title":"E2E Log"}')
LG=$(echo "$G" | jq -r .id)
LP=$(upload "$LG" "$TMP/a.jpg" -F 'alt=Logged photo' | jq -r .id)
# A failed publish: no image.
curl -s -o /dev/null -H "$AUTH" -F 'alt=No file' "$BASE/api/lr/galleries/$LG/photos"
# Not the plugin: no token. Must not be logged.
curl -s -o /dev/null -X POST "$BASE/api/lr/galleries/$LG/photos"

# Rows are written after the response is sent; give them a moment.
sleep 2
LOG=$(cd "$ROOT" && npx --no-install dotenv -e .env.local -- node --input-type=module -e '
  import { neon } from "@neondatabase/serverless";
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql`select action, ok, status, error, photo_id, gallery_title from lr_events
    where gallery_id = ${process.argv[1]} order by id`;
  console.log(rows.map((r) => [r.action, r.ok, r.status, r.photo_id ?? "", r.gallery_title ?? "", r.error ?? ""].join("|")).join("\n"));
' "$LG" 2>/dev/null)
expect_match "gallery create is logged with its title" '^gallery\.create\|true\|201\|\|E2E Log\|$' "$(echo "$LOG" | sed -n 1p)"
expect_match "photo publish is logged with the photo id" "^gallery-photo\.publish\|true\|201\|$LP\|E2E Log\|\$" "$(echo "$LOG" | sed -n 2p)"
expect_match "failed publish is logged with the plugin's message" '^gallery-photo\.publish\|false\|400\|\|E2E Log\|Missing the photo file' "$(echo "$LOG" | sed -n 3p)"
expect "calls without the token aren't logged" 3 "$(echo "$LOG" | grep -c .)"

A=$(curl -s -b "$ADMIN_JAR" "$BASE/admin/lightroom")
expect_match "admin log shows the publish" 'Published 1 photo to .{0,20}E2E Log' "$A"
expect_match "admin log shows the failure" 'Missing the photo file' "$A"
expect "admin log signed out → sign-in redirect" 307 "$(code "$BASE/admin/lightroom")"
