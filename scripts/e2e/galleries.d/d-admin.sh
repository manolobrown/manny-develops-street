# Part D: admin pages. Sourced by galleries.sh.

echo "D. Admin pages"
G=$(new_gallery '{"title":"E2E Admin View","showNames":false}')
AG=$(echo "$G" | jq -r .id); AS=$(echo "$G" | jq -r .slug)
AP=$(upload "$AG" "$TMP/a.jpg" -F 'alt=Admin photo' | jq -r .id)
JA="$TMP/jarA"
curl -s -o /dev/null -c "$JA" -b "$JA" -H 'Content-Type: application/json' -d '{"name":"Grandma Rosa"}' "$BASE/api/g/$AS/visitor"
curl -s -o /dev/null -X PUT -b "$JA" -c "$JA" "$BASE/api/g/$AS/photos/$AP/favorite"
curl -s -o /dev/null -b "$JA" -H 'Content-Type: application/json' -d '{"body":"So beautiful"}' "$BASE/api/g/$AS/photos/$AP/comments"
JB="$TMP/jarB"
curl -s -o /dev/null -X PUT -b "$JB" -c "$JB" "$BASE/api/g/$AS/photos/$AP/favorite"

expect "admin list without auth → 401" 401 "$(code "$BASE/admin/galleries")"
L=$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries")
expect_match "admin list shows the gallery" 'E2E Admin View' "$L"
expect "admin detail without auth → 401" 401 "$(code "$BASE/admin/galleries/$AG")"
expect_match "admin detail shows the gallery link" "/g/$AS" "$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$AG")"
# Visitors, favorites and comments are on the Activity tab.
D=$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$AG?tab=activity")
expect_match "admin detail names who favorited (even with show_names off)" 'Grandma Rosa' "$D"
expect_match "admin detail counts anonymous favorites" 'Someone' "$D"
expect_match "admin detail shows the comment" 'So beautiful' "$D"
expect "admin detail of unknown gallery → 404" 404 "$(code -u "admin:$ADMIN_PW" "$BASE/admin/galleries/00000000-0000-0000-0000-000000000000")"
expect_no_match "portfolio moderation queue doesn't list gallery comments" 'So beautiful' "$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/comments")"
