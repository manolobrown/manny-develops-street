# Part E: cover photo (keyword "cover" in Lightroom → cover=1 on upload). Sourced by galleries.sh.

echo "E. Cover photo"
G=$(new_gallery '{"title":"E2E Cover"}')
CG=$(echo "$G" | jq -r .id); CS=$(echo "$G" | jq -r .slug)
FIRST=$(upload "$CG" "$TMP/a.jpg" -F 'alt=First by time' -F 'capturedAt=2026-01-01T10:00:00Z')
C2=$(upload "$CG" "$TMP/b.jpg" -F 'alt=The cover' -F 'capturedAt=2026-01-02T10:00:00Z' -F 'cover=1')
FIRST_SRC=$(echo "$FIRST" | jq -r .src); COVER_ID=$(echo "$C2" | jq -r .id); COVER_SRC=$(echo "$C2" | jq -r .src)
expect "gallery reports its cover" "$COVER_ID" "$(curl -s -H "$AUTH" "$BASE/api/lr/galleries/$CG" | jq -r .coverPhotoId)"
expect_match "link preview uses the cover, not the first photo" "og:image\" content=\"$COVER_SRC" "$(curl -s "$BASE/g/$CS")"
R=$(curl -s -H "$AUTH" -F "photo=@$TMP/c.jpg;type=image/jpeg" -F 'alt=No longer the cover' -F 'cover=0' "$BASE/api/lr/gallery-photos/$COVER_ID")
expect "republishing without the keyword clears the cover" "null" "$(curl -s -H "$AUTH" "$BASE/api/lr/galleries/$CG" | jq -r .coverPhotoId)"
expect_match "preview falls back to the first photo" "og:image\" content=\"$FIRST_SRC" "$(curl -s "$BASE/g/$CS")"
curl -s -o /dev/null -X DELETE -H "$AUTH" "$BASE/api/lr/gallery-photos/$COVER_ID"
