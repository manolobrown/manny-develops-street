# Part I: download the whole gallery or your favorites as a zip. Sourced by galleries.sh.

echo "I. Zip downloads"
G=$(new_gallery '{"title":"E2E Zip Family","allowDownloads":false}')
ZG=$(echo "$G" | jq -r .id); ZS=$(echo "$G" | jq -r .slug)
Z1=$(upload "$ZG" "$TMP/a.jpg" -F 'alt=Z1' -F 'capturedAt=2026-11-27T14:01:00Z' | jq -r .id)
Z2=$(upload "$ZG" "$TMP/b.jpg" -F 'alt=Z2' -F 'capturedAt=2026-11-27T14:02:00Z' | jq -r .id)
Z3=$(upload "$ZG" "$TMP/c.jpg" -F 'alt=Z3' -F 'capturedAt=2026-11-27T14:03:00Z' | jq -r .id)
JZ="$TMP/jarZip"
expect "zip with downloads off → 403" 403 "$(code -b "$JZ" "$BASE/api/g/$ZS/download?set=all")"
curl -s -o /dev/null -X PUT -H "$AUTH" -H 'Content-Type: application/json' -d '{"title":"E2E Zip Family","allowDownloads":true}' "$BASE/api/lr/galleries/$ZG"

H=$(curl -s -D - -o "$TMP/all.zip" -b "$JZ" "$BASE/api/g/$ZS/download?set=all")
expect_match "zip of everything → 200" '^HTTP/[0-9.]+ 200' "$H"
expect_match "zip content type" 'content-type: application/zip' "$(printf '%s' "$H" | tr 'A-Z' 'a-z')"
expect_match "zip is an attachment named after the gallery" 'filename="e2e-zip-family.zip"' "$H"
expect "zip has every photo" "e2e-zip-family-01.jpg e2e-zip-family-02.jpg e2e-zip-family-03.jpg" "$(unzip -Z1 "$TMP/all.zip" 2>/dev/null | sort | tr '\n' ' ' | sed 's/ $//')"
expect "zip files are real JPEGs" "jpeg" "$(cd "$TMP" && rm -rf z && mkdir z && cd z && unzip -q ../all.zip && cd "$ROOT" && node -e 'require("sharp")(process.argv[1]).metadata().then(m=>console.log(m.format))' "$TMP/z/e2e-zip-family-02.jpg")"

expect "favorites zip with no favorites → 400" 400 "$(code -b "$JZ" -c "$JZ" "$BASE/api/g/$ZS/download?set=favorites")"
curl -s -o /dev/null -X PUT -b "$JZ" -c "$JZ" "$BASE/api/g/$ZS/photos/$Z1/favorite"
curl -s -o /dev/null -X PUT -b "$JZ" -c "$JZ" "$BASE/api/g/$ZS/photos/$Z3/favorite"
curl -s -o "$TMP/fav.zip" -b "$JZ" "$BASE/api/g/$ZS/download?set=favorites"
expect "favorites zip has only the favorites, numbered as in the gallery" "e2e-zip-family-01.jpg e2e-zip-family-03.jpg" "$(unzip -Z1 "$TMP/fav.zip" 2>/dev/null | sort | tr '\n' ' ' | sed 's/ $//')"
expect "unknown set → 400" 400 "$(code -b "$JZ" "$BASE/api/g/$ZS/download?set=bogus")"

G=$(new_gallery '{"title":"E2E Zip Locked","allowDownloads":true,"password":"zz"}')
expect "zip of a locked gallery without the password → 401" 401 "$(code "$BASE/api/g/$(echo "$G" | jq -r .slug)/download?set=all")"
expect_match "toolbar offers the download menu when downloads are on" 'aria-haspopup="menu"' "$(curl -s -b "$JZ" "$BASE/g/$ZS")"
