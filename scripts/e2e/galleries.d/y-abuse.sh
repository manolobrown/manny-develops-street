# Part Y: abuse limits on unlock and favorites. Runs near the end: it uses up this IP's allowances.
# Sourced by galleries.sh.

echo "Y. Abuse limits"
G=$(new_gallery '{"title":"E2E Guarded","password":"right-one"}')
YS=$(echo "$G" | jq -r .slug)
for i in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -o /dev/null -H 'Content-Type: application/json' -d "{\"password\":\"guess$i\"}" "$BASE/api/g/$YS/unlock"
done
expect "11th password try in 10 minutes → 429, even if right" 429 "$(code -H 'Content-Type: application/json' -d '{"password":"right-one"}' "$BASE/api/g/$YS/unlock")"

G=$(new_gallery '{"title":"E2E Hearts"}')
HG=$(echo "$G" | jq -r .id); HS=$(echo "$G" | jq -r .slug)
HP=$(upload "$HG" "$TMP/a.jpg" -F 'alt=Heart target' | jq -r .id)
LAST=""
for i in $(seq 1 30); do
  LAST=$(code -X PUT "$BASE/api/g/$HS/photos/$HP/favorite")   # no cookie: a new visitor each time
done
expect "cookieless favorite flood from one IP is cut off" 429 "$LAST"
COUNT=$(curl -s "$BASE/api/g/$HS/state" | jq -r ".favorites.$HP.count")
if [ "$COUNT" -le 25 ]; then pass "flood didn't push the count past the per-IP visitor limit ($COUNT)"; else fail "count reached $COUNT"; fi
