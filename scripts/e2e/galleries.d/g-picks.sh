# Part G: heart overlay, tiles without numbers, "Send my picks". Sourced by galleries.sh.

echo "G. Favoriting and picks"
G=$(new_gallery '{"title":"E2E Picks"}')
PG=$(echo "$G" | jq -r .id); PS=$(echo "$G" | jq -r .slug)
P1=$(upload "$PG" "$TMP/a.jpg" -F 'alt=Pick one' | jq -r .id)
P2=$(upload "$PG" "$TMP/b.jpg" -F 'alt=Pick two' | jq -r .id)
H=$(curl -s "$BASE/g/$PS")
expect_match "tiles have an overlay heart" 'data-heart-overlay' "$H"
expect_no_match "tiles no longer show position numbers" 'class="tabular-nums">01<' "$H"

JP="$TMP/jarPicks"; API="$BASE/api/g/$PS"
picks() { curl -s -o /dev/null -w '%{http_code}' -X POST -b "$JP" -c "$JP" "$API/picks"; }
expect "send picks with no favorites → 400" 400 "$(picks)"
curl -s -o /dev/null -X PUT -b "$JP" -c "$JP" "$API/photos/$P1/favorite"
curl -s -o /dev/null -X PUT -b "$JP" -c "$JP" "$API/photos/$P2/favorite"
R=$(curl -s -w ' [%{http_code}]' -X POST -b "$JP" -c "$JP" "$API/picks")
expect_match "send picks without a name → 400 name_required" 'name_required.*\[400\]' "$R"
curl -s -o /dev/null -b "$JP" -c "$JP" -H 'Content-Type: application/json' -d '{"name":"Client Carla"}' "$API/visitor"
R=$(curl -s -w ' [%{http_code}]' -X POST -b "$JP" -c "$JP" "$API/picks")
expect_match "send picks → 200 with the count" '"count":2.*\[200\]' "$R"
expect "send picks without access to a locked gallery → 404 for unknown gallery" 404 "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/g/zzzzzzzzzzzzzzzz/picks")"
expect_match "admin shows the picks were sent" 'sent [0-9]+ picks' "$(curl -s -u "admin:$ADMIN_PW" "$BASE/admin/galleries/$PG?tab=activity")"
picks >/dev/null; picks >/dev/null
expect "4th send within an hour → 429" 429 "$(picks)"
