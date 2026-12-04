# Part B: visitor access and API. Sourced by scripts/e2e/galleries.sh (uses its helpers).

echo "B. Visitor access and API"
J1="$TMP/jar1"; J2="$TMP/jar2"
put_gallery() { # id json
  curl -s -X PUT -H "$AUTH" -H 'Content-Type: application/json' -d "$2" "$BASE/api/lr/galleries/$1"
}
G=$(new_gallery '{"title":"E2E Clients","allowDownloads":false,"showNames":false,"password":"pw1"}')
BG=$(echo "$G" | jq -r .id); BS=$(echo "$G" | jq -r .slug)
BP=$(upload "$BG" "$TMP/a.jpg" -F 'alt=Client photo' | jq -r .id)
API="$BASE/api/g/$BS"

expect "unknown slug → 404" 404 "$(code "$BASE/api/g/zzzzzzzzzzzzzzzz/state")"
expect "locked state without cookie → 401" 401 "$(code "$API/state")"
expect "wrong password → 401" 401 "$(code -c "$J1" -H 'Content-Type: application/json' -d '{"password":"nope"}' "$API/unlock")"
expect "right password → 200" 200 "$(code -c "$J1" -b "$J1" -H 'Content-Type: application/json' -d '{"password":"pw1"}' "$API/unlock")"
expect "state with cookie → 200" 200 "$(code -b "$J1" "$API/state")"
expect "photo count" 1 "$(curl -s -b "$J1" "$API/state" | jq -r .gallery.photoCount)"

# Review 3: gallery A's cookie gives nothing on gallery B
G2=$(new_gallery '{"title":"E2E Other","password":"pwB"}')
OS=$(echo "$G2" | jq -r .slug)
expect "gallery A cookie on password gallery B → 401" 401 "$(code -b "$J1" "$BASE/api/g/$OS/state")"

# Favorites
F=$(curl -s -X PUT -b "$J1" -c "$J1" "$API/photos/$BP/favorite")
expect "favorite → count 1" 1 "$(echo "$F" | jq -r .count)"
S=$(curl -s -b "$J1" "$API/state")
expect "state shows mine" true "$(echo "$S" | jq -r ".favorites.$BP.mine")"
expect_no_match "names hidden when show_names is off" '"names"' "$S"
expect "unknown photo favorite → 404" 404 "$(code -X PUT -b "$J1" "$API/photos/gpAAAAAAAAAAAAAA/favorite")"
expect "set name" Ana "$(curl -s -b "$J1" -c "$J1" -H 'Content-Type: application/json' -d '{"name":"Ana"}' "$API/visitor" | jq -r .name)"
expect "visitor name in state" Ana "$(curl -s -b "$J1" "$API/state" | jq -r .visitor.name)"
curl -s -o /dev/null -c "$J2" -H 'Content-Type: application/json' -d '{"password":"pw1"}' "$API/unlock"
curl -s -o /dev/null -X PUT -b "$J2" -c "$J2" "$API/photos/$BP/favorite"
expect "second visitor → count 2" 2 "$(curl -s -b "$J2" "$API/state" | jq -r ".favorites.$BP.count")"
put_gallery "$BG" '{"title":"E2E Clients","allowDownloads":false,"showNames":true}' >/dev/null
expect "names shown when show_names is on" '["Ana","Someone"]' "$(curl -s -b "$J1" "$API/state" | jq -c ".favorites.$BP.names")"
put_gallery "$BG" '{"title":"E2E Clients","allowDownloads":false,"showNames":false}' >/dev/null
curl -s -o /dev/null -X DELETE -b "$J2" "$API/photos/$BP/favorite"
expect "unfavorite → count 1" 1 "$(curl -s -b "$J2" "$API/state" | jq -r ".favorites.$BP.count")"

# Comments
C=$(curl -s -b "$J1" -c "$J1" -H 'Content-Type: application/json' -d '{"body":"Love this one"}' -w ' %{http_code}' "$API/photos/$BP/comments")
expect_match "post comment → 201" ' 201$' "$C"
L=$(curl -s -b "$J1" "$API/photos/$BP/comments")
expect "comment visible immediately with name" "Ana: Love this one" "$(echo "$L" | jq -r '.comments[0] | "\(.name): \(.body)"')"
expect "comments locked without cookie → 401" 401 "$(code "$API/photos/$BP/comments")"
expect "portfolio frame route ignores gp ids" 404 "$(code "$BASE/work/after-dark/$BP")"

# Downloads (Review 5)
expect "download off → 403" 403 "$(code -b "$J1" "$API/photos/$BP/download")"
put_gallery "$BG" '{"title":"E2E Clients","allowDownloads":true,"showNames":false}' >/dev/null
H=$(curl -s -D - -o "$TMP/dl.jpg" -b "$J1" "$API/photos/$BP/download")
expect_match "download on → 200" '^HTTP/[0-9.]+ 200' "$H"
expect_match "download is an attachment named after the gallery" 'attachment; filename="e2e-clients-01.jpg"' "$H"
expect "downloaded file is the JPEG" "jpeg" "$(cd "$ROOT" && node -e 'require("sharp")(process.argv[1]).metadata().then(m=>console.log(m.format))' "$TMP/dl.jpg")"

# Review 1: password change ends existing access
put_gallery "$BG" '{"title":"E2E Clients","allowDownloads":true,"showNames":false,"password":"pw2"}' >/dev/null
expect "old cookie after password change → 401" 401 "$(code -b "$J1" "$API/state")"
expect "old password no longer works" 401 "$(code -c "$J1" -b "$J1" -H 'Content-Type: application/json' -d '{"password":"pw1"}' "$API/unlock")"
expect "new password works" 200 "$(code -c "$J1" -b "$J1" -H 'Content-Type: application/json' -d '{"password":"pw2"}' "$API/unlock")"

# Review 2: new link
NS=$(curl -s -X POST -H "$AUTH" "$BASE/api/lr/galleries/$BG/new-link" | jq -r .slug)
expect "old slug → 404 after new link" 404 "$(code -b "$J1" "$API/state")"
expect "access cookie still valid on new link" 200 "$(code -b "$J1" "$BASE/api/g/$NS/state")"
expect "favorites kept on new link" true "$(curl -s -b "$J1" "$BASE/api/g/$NS/state" | jq -r ".favorites.$BP.mine")"
API="$BASE/api/g/$NS"

# Rate limit: 5 comments per 10 minutes (one already posted)
for i in 2 3 4 5; do curl -s -o /dev/null -b "$J1" -H 'Content-Type: application/json' -d "{\"body\":\"c$i\"}" "$API/photos/$BP/comments"; done
expect "6th comment → 429" 429 "$(code -b "$J1" -H 'Content-Type: application/json' -d '{"body":"c6"}' "$API/photos/$BP/comments")"

# Gallery without a password: open to anyone with the link
G3=$(new_gallery '{"title":"E2E Open"}')
expect "open gallery state without cookie → 200" 200 "$(code "$BASE/api/g/$(echo "$G3" | jq -r .slug)/state")"
