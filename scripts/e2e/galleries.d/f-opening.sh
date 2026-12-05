# Part F: cover opening, sticky toolbar, moments. Sourced by galleries.sh.

echo "F. Cover opening and moments"
G=$(new_gallery '{"title":"E2E Opening","description":"A short note."}')
FG=$(echo "$G" | jq -r .id); FS=$(echo "$G" | jq -r .slug)
upload "$FG" "$TMP/a.jpg" -F 'alt=Early one' -F 'capturedAt=2026-11-27T14:10:00Z' >/dev/null
upload "$FG" "$TMP/b.jpg" -F 'alt=Early two' -F 'capturedAt=2026-11-27T14:20:00Z' >/dev/null
COVER=$(upload "$FG" "$TMP/c.jpg" -F 'alt=Evening one' -F 'capturedAt=2026-11-27T19:00:00Z' -F 'cover=1')
H=$(curl -s "$BASE/g/$FS")
expect_match "opening shows the cover photo" "data-gallery-cover" "$H"
expect_match "cover uses the chosen cover photo" "data-cover-photo=\"$(echo "$COVER" | jq -r .id)\"" "$H"
expect_match "cover shows the date" "November 27, 2026" "$H"
expect_match "toolbar is on the page" "data-gallery-toolbar" "$H"
expect_match "first moment heading" "Moment 01" "$H"
expect_match "second moment heading with its time" "Moment 02.{0,80}7:00 PM" "$H"

G=$(new_gallery '{"title":"E2E One Moment"}')
OG=$(echo "$G" | jq -r .id); OS=$(echo "$G" | jq -r .slug)
upload "$OG" "$TMP/a.jpg" -F 'alt=Only' -F 'capturedAt=2026-11-27T14:10:00Z' >/dev/null
expect_no_match "a single moment gets no heading" "Moment 01" "$(curl -s "$BASE/g/$OS")"
