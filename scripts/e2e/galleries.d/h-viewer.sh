# Part H: gallery viewer refresh — top action bar, phone bar, windowed filmstrip, slideshow.
# Sourced by galleries.sh.

echo "H. Gallery viewer"
G=$(new_gallery '{"title":"E2E Viewer","allowDownloads":true}')
VG=$(echo "$G" | jq -r .id); VS=$(echo "$G" | jq -r .slug)
FIRST=""
for i in $(seq 1 65); do
  id=$(upload "$VG" "$TMP/a.jpg" -F "alt=V$i" -F "capturedAt=$(printf '2026-11-27T14:%02d:00Z' $((i % 60)))" | jq -r .id)
  [ -z "$FIRST" ] && FIRST=$id
done
V=$(curl -s "$BASE/g/$VS/$FIRST")
expect_match "gallery viewer has the top action bar" 'data-viewer-actions' "$V"
expect_match "gallery viewer has the phone action bar" 'data-viewer-bottom-bar' "$V"
expect_match "gallery viewer offers a slideshow" 'data-slideshow' "$V"
THUMBS=$(echo "$V" | grep -o 'aria-label="Frame ' | wc -l | tr -d ' ')
if [ "$THUMBS" -gt 0 ] && [ "$THUMBS" -le 61 ]; then pass "filmstrip renders a window of thumbnails ($THUMBS of 65)"; else fail "filmstrip renders $THUMBS thumbnails (want 1–61)"; fi
P=$(curl -s "$BASE/work/through-the-glass/ttg-07")
expect_no_match "portfolio viewer keeps its own layout (no gallery action bar)" 'data-viewer-actions' "$P"
expect_match "portfolio viewer still has its share menu" 'aria-haspopup="menu"' "$P"
