# Part J: deleting a gallery from the admin page. Sourced by galleries.sh.

echo "J. Delete from the admin page"
G=$(new_gallery '{"title":"E2E Delete Me"}')
DG=$(echo "$G" | jq -r .id); DS=$(echo "$G" | jq -r .slug)
DP=$(upload "$DG" "$TMP/a.jpg" -F 'alt=Doomed' | jq -r .id)
admin_delete() { # confirm-text → "code location"
  curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -u "admin:$ADMIN_PW" --data-urlencode "confirm=$1" "$BASE/admin/galleries/$DG/delete"
}
gallery_status() { code -H "$AUTH" "$BASE/api/lr/galleries/$DG"; }

expect_match "admin page shows the delete form" 'Delete forever' "$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$DG?tab=settings")"
expect "delete without the admin password → 401" 401 "$(code --data-urlencode "confirm=E2E Delete Me" "$BASE/admin/galleries/$DG/delete")"
expect_match "wrong title → back to the gallery page" '^303 .*/admin/galleries/'"$DG"'\?delete=mismatch' "$(admin_delete "Something else")"
expect "wrong title deletes nothing" 200 "$(gallery_status)"
expect_match "mismatch is explained" "didn(&#x27;|'|’)t match" "$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$DG?delete=mismatch")"
expect "empty confirmation deletes nothing" 200 "$(admin_delete "" >/dev/null; gallery_status)"
expect_match "matching title (any case/spacing) → back to the list" '^303 .*/admin/galleries\?deleted=1$' "$(admin_delete "  e2e   delete me ")"
expect "gallery is gone from the API" 404 "$(gallery_status)"
expect "gallery link is gone" 404 "$(code "$BASE/g/$DS")"
expect "photo page is gone" 404 "$(code "$BASE/g/$DS/$DP")"
expect_match "list page confirms the delete" 'Gallery deleted' "$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries?deleted=1")"
expect_match "deleting again just returns to the list" '^303 .*/admin/galleries$' "$(admin_delete "E2E Delete Me")"
expect "Lightroom deleting the collection afterwards still succeeds" true "$(curl -s -X DELETE -H "$AUTH" "$BASE/api/lr/galleries/$DG" | jq -r .ok)"
