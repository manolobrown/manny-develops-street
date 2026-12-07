# Part K: admin edits survive a Lightroom republish; hidden photos stay private.
# Sourced by galleries.sh.
#
# The admin's server actions can't be called with curl, so this writes the
# same columns they write (overrides, hidden, sort_order; see
# lib/admin/overrides.ts) and checks what Lightroom and visitors then see.

echo "K. Admin overrides"
G=$(new_gallery '{"title":"E2E Overrides","description":"From Lightroom","allowDownloads":false,"showNames":false}')
KG=$(echo "$G" | jq -r .id); KS=$(echo "$G" | jq -r .slug)
KP1=$(upload "$KG" "$TMP/a.jpg" -F 'alt=LR alt one' -F 'caption=LR caption one' -F 'capturedAt=2026-01-01T10:00:00Z' | jq -r .id)
KP2=$(upload "$KG" "$TMP/b.jpg" -F 'alt=LR alt two' -F 'capturedAt=2026-01-01T11:00:00Z' | jq -r .id)

db() { (cd "$ROOT" && npx --no-install dotenv -e .env.local -- node --input-type=module -e "
  import { neon } from '@neondatabase/serverless';
  const sql = neon(process.env.DATABASE_URL);
  const [g, p1, p2] = process.argv.slice(1);
  $1" "$KG" "$KP1" "$KP2" 2>/dev/null); }

# What the admin does: edit a caption and the description, hide photo 2, put 2 before 1.
db "await sql\`update gallery_photos set overrides = '{\"caption\":\"Admin caption\"}'::jsonb where id = \${p1}\`;
    await sql\`update galleries set overrides = '{\"description\":\"Admin description\"}'::jsonb where id = \${g}\`;
    await sql\`update gallery_photos set hidden = true, sort_order = 1 where id = \${p2}\`;
    await sql\`update gallery_photos set sort_order = 2 where id = \${p1}\`;"

# Lightroom republishes photo 1 with new metadata, and the gallery settings.
expect "republish photo 1 → 200" 200 "$(code -H "$AUTH" -F "photo=@$TMP/a.jpg;type=image/jpeg" -F 'alt=LR alt changed' \
  -F 'caption=LR caption changed' -F "galleryId=$KG" "$BASE/api/lr/gallery-photos/$KP1")"
R=$(curl -s -X PUT -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"title":"E2E Overrides renamed","description":"LR description changed","allowDownloads":false,"showNames":false}' \
  "$BASE/api/lr/galleries/$KG")
expect "gallery title follows Lightroom (not edited in the admin)" "E2E Overrides renamed" "$(echo "$R" | jq -r .title)"
expect "gallery description keeps the admin edit" "Admin description" "$(echo "$R" | jq -r .description)"

STORED=$(db "const [r] = await sql\`select alt, caption, overrides->>'caption' as o from gallery_photos where id = \${p1}\`;
  console.log([r.alt, r.caption, r.o].join('|'));")
expect "republish updates the Lightroom columns but keeps the override" "LR alt changed|LR caption changed|Admin caption" "$STORED"

PHOTO=$(curl -s "$BASE/g/$KS/$KP1")
expect_match "visitors see the admin caption" 'Admin caption' "$PHOTO"
expect_no_match "visitors don't see the replaced Lightroom caption" 'LR caption changed' "$PHOTO"
PAGE=$(curl -s "$BASE/g/$KS")
expect_no_match "hidden photo isn't in the shared gallery at all" "$KP2" "$PAGE"
expect "hidden photo's page → 404" 404 "$(code "$BASE/g/$KS/$KP2")"
expect "hidden photo can't be favorited" 404 "$(code -X PUT "$BASE/api/g/$KS/photos/$KP2/favorite")"
expect "Lightroom still finds the hidden photo" 200 "$(code -H "$AUTH" "$BASE/api/lr/gallery-photos/$KP2")"

ADMIN=$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$KG")
expect_match "admin still lists the hidden photo" "$KP2" "$ADMIN"

# "Revert to Lightroom": drop the override, and the Lightroom value is back.
db "await sql\`update gallery_photos set overrides = '{}'::jsonb where id = \${p1}\`;"
expect_match "after revert, visitors see Lightroom's caption" 'LR caption changed' "$(curl -s "$BASE/g/$KS/$KP1")"
