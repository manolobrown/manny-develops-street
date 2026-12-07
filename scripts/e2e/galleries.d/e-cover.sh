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

# Cover chosen on the site (admin), "most recent choice wins" with Lightroom's keyword.
G=$(new_gallery '{"title":"E2E Cover Rules"}')
RG=$(echo "$G" | jq -r .id)
X=$(upload "$RG" "$TMP/a.jpg" -F 'alt=X' -F 'cover=0' | jq -r .id)
Y=$(upload "$RG" "$TMP/b.jpg" -F 'alt=Y' -F 'cover=1' | jq -r .id)
Z=$(upload "$RG" "$TMP/c.jpg" -F 'alt=Z' -F 'cover=0' | jq -r .id)
cover() { curl -s -H "$AUTH" "$BASE/api/lr/galleries/$RG" | jq -r '"\(.coverPhotoId)/\(.coverSource)"'; }
site_cover() { curl -s -o /dev/null -w '%{http_code}' -u "admin:$ADMIN_PW" --data-urlencode "photoId=$1" "$BASE/admin/galleries/$RG/cover"; }
republish() { curl -s -o /dev/null -H "$AUTH" -F "photo=@$TMP/a.jpg;type=image/jpeg" -F "alt=$1" -F "cover=$2" "$BASE/api/lr/gallery-photos/$1"; }
expect "keyword in Lightroom sets the cover" "$Y/lightroom" "$(cover)"
expect "site cover without the admin password → 401" 401 "$(code --data-urlencode "photoId=$X" "$BASE/admin/galleries/$RG/cover")"
expect "site cover form redirects back to the gallery page" 303 "$(site_cover "$X")"
expect "choosing on the site overrides the keyword" "$X/site" "$(cover)"
republish "$Y" 1
expect "republishing the keyworded photo (unrelated edit) keeps the site's choice" "$X/site" "$(cover)"
republish "$X" 0
expect "republishing the site's cover without the keyword keeps it" "$X/site" "$(cover)"
republish "$Z" 1; republish "$Y" 0
expect "moving the keyword to another photo makes it the cover" "$Z/lightroom" "$(cover)"
republish "$Y" 0
expect "republishing the old keyworded photo doesn't touch the cover" "$Z/lightroom" "$(cover)"
expect "site: use first photo" 303 "$(site_cover "")"
expect "use first photo clears the cover" "null/null" "$(cover)"
expect "a photo from another gallery can't be the cover" 400 "$(site_cover "gpAAAAAAAAAAAAAA")"
site_cover "$Y" >/dev/null
A=$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$RG")
# Make cover is in the selection bar (client-side); the grid marks the current cover.
expect_match "admin photos tab marks the cover" '>Cover<' "$A"
# Where the cover came from, and the way back to the first photo, are on the Settings tab.
A=$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$RG?tab=settings")
expect_match "admin page marks the cover and says where it was chosen" 'chosen here' "$A"
expect_match "admin page offers Use first photo" 'Use first photo' "$A"
