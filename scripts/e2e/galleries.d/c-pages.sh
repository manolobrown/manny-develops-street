# Part C: gallery pages — privacy headers, password gate, previews. Sourced by galleries.sh.

echo "C. Gallery pages"
G=$(new_gallery '{"title":"E2E Open Page","description":"An open gallery"}')
OG=$(echo "$G" | jq -r .id); OS=$(echo "$G" | jq -r .slug)
OP=$(upload "$OG" "$TMP/a.jpg" -F 'alt=Open page photo' | jq -r .id)
H=$(curl -s -D - -o "$TMP/open.html" "$BASE/g/$OS")
expect_match "open gallery page → 200" '^HTTP/[0-9.]+ 200' "$H"
expect_match "X-Robots-Tag noindex header" 'x-robots-tag: noindex, nofollow' "$(echo "$H" | tr 'A-Z' 'a-z')"
expect_match "robots noindex meta" '<meta name="robots" content="noindex, nofollow' "$(cat "$TMP/open.html")"
expect_match "og:image is the first photo" '<meta property="og:image" content="https://[^"]*blob.vercel-storage.com/galleries/' "$(cat "$TMP/open.html")"
expect_match "og:title is the gallery title" '<meta property="og:title" content="E2E Open Page"' "$(cat "$TMP/open.html")"
expect_match "grid shows the photo" 'Open page photo' "$(cat "$TMP/open.html")"
expect "photo page → 200" 200 "$(code "$BASE/g/$OS/$OP")"
expect "photo from another gallery → 404" 404 "$(code "$BASE/g/zzzzzzzzzzzzzzzz/$OP")"
expect "unknown gallery page → 404" 404 "$(code "$BASE/g/zzzzzzzzzzzzzzzz")"

G=$(new_gallery '{"title":"E2E Locked Page","password":"secret"}')
LG=$(echo "$G" | jq -r .id); LS=$(echo "$G" | jq -r .slug)
LP=$(upload "$LG" "$TMP/b.jpg" -F 'alt=Locked page photo' | jq -r .id)
curl -s -o "$TMP/locked.html" "$BASE/g/$LS"
expect_match "locked gallery shows the password form" 'type="password"' "$(cat "$TMP/locked.html")"
expect_no_match "locked gallery leaks no photo URL" 'blob.vercel-storage.com' "$(cat "$TMP/locked.html")"
expect_no_match "locked gallery leaks no alt text" 'Locked page photo' "$(cat "$TMP/locked.html")"
expect_no_match "locked gallery has no og:image" 'og:image' "$(cat "$TMP/locked.html")"
expect_match "locked gallery og:title is the title" '<meta property="og:title" content="E2E Locked Page"' "$(cat "$TMP/locked.html")"
curl -s -o "$TMP/lockedphoto.html" "$BASE/g/$LS/$LP"
expect_no_match "locked photo page leaks no photo URL" 'blob.vercel-storage.com' "$(cat "$TMP/lockedphoto.html")"
curl -s -o /dev/null -c "$TMP/jarL" -H 'Content-Type: application/json' -d '{"password":"secret"}' "$BASE/api/g/$LS/unlock"
expect_match "unlocked gallery shows the photo" 'Locked page photo' "$(curl -s -b "$TMP/jarL" "$BASE/g/$LS")"

expect_match "robots.txt disallows /g/" 'Disallow: /g/' "$(curl -s "$BASE/robots.txt")"
expect_no_match "sitemap has no galleries" '/g/' "$(curl -s "$BASE/sitemap.xml")"
expect_no_match "portfolio home has no gallery photos" 'galleries/' "$(curl -s "$BASE/")"
