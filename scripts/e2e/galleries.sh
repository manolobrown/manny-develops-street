#!/bin/bash
# End-to-end checks for shared galleries against a running server.
#
#   npm run dev   (in another terminal)
#   bash scripts/e2e/galleries.sh [http://localhost:3000]
#
# Uses the shared Neon database and Blob store (from .env.local) and deletes
# everything it creates, even when a check fails. Needs curl, jq and node.

set -u
BASE=${1:-http://localhost:3000}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
envval() { grep "^$1=" "$ROOT/.env.local" | head -1 | cut -d= -f2- | sed 's/^"//; s/"$//'; }
TOKEN=$(envval LR_PUBLISH_TOKEN)
E2E_EMAIL=$(envval E2E_ADMIN_EMAIL)
E2E_PW=$(envval E2E_ADMIN_PASSWORD)
TMP=$(mktemp -d)
AUTH="Authorization: Bearer $TOKEN"
CREATED="$TMP/created-galleries"
ALL_CREATED="$TMP/all-created-galleries"   # never cleared: for the final leftover check
: > "$CREATED"; : > "$ALL_CREATED"
RUN_STARTED=$(date -u +%Y-%m-%dT%H:%M:%SZ)  # this run's Lightroom log rows are removed at the end
FAILED=0

pass() { echo "  ok   $1"; }
fail() { echo "  FAIL $1"; FAILED=1; }
expect() { # label expected actual
  if [ "$2" = "$3" ]; then pass "$1"; else fail "$1 (expected '$2', got '$3')"; fi
}
expect_match() { # label regex actual
  if printf '%s' "$3" | grep -E "$2" >/dev/null; then pass "$1"; else fail "$1 (expected /$2/, got '$(printf '%s' "$3" | head -c 200)')"; fi
}
expect_no_match() {
  if printf '%s' "$3" | grep -E "$2" >/dev/null; then fail "$1 (unexpected /$2/)"; else pass "$1"; fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

# Deletes every gallery this run created (ids are kept in a file: helpers run in subshells).
delete_created() {
  [ -f "$CREATED" ] || return 0
  while read -r g; do
    [ -n "$g" ] && curl -s -o /dev/null -X DELETE -H "$AUTH" "$BASE/api/lr/galleries/$g"
  done < "$CREATED"
  : > "$CREATED"
}
# Sign the e2e admin out, so the run leaves no session behind.
admin_sign_out() { [ -f "$ADMIN_JAR" ] && curl -s -o /dev/null -X POST -b "$ADMIN_JAR" -H "Origin: $BASE" "$BASE/api/auth/sign-out"; }
cleanup() { delete_created; admin_sign_out; rm -rf "$TMP"; }
trap cleanup EXIT

# Test images
(cd "$ROOT" && node -e '
  const sharp = require("sharp");
  const [a, b, c] = process.argv.slice(1);
  Promise.all([
    sharp({ create: { width: 1200, height: 800, channels: 3, background: "#2a3a5a" } }).jpeg().toFile(a),
    sharp({ create: { width: 800, height: 1200, channels: 3, background: "#7a2a2a" } }).jpeg().toFile(b),
    sharp({ create: { width: 1000, height: 1000, channels: 3, background: "#2a6a3a" } }).jpeg().toFile(c),
  ]);' "$TMP/a.jpg" "$TMP/b.jpg" "$TMP/c.jpg")

new_gallery() { # json → prints response; records id for cleanup
  local r
  r=$(curl -s -H "$AUTH" -H 'Content-Type: application/json' -d "$1" "$BASE/api/lr/galleries")
  echo "$r" | jq -r '.id // empty' | tee -a "$ALL_CREATED" >> "$CREATED"
  echo "$r"
}
upload() { # galleryId file extra-curl-args...
  local g=$1 f=$2; shift 2
  curl -s -H "$AUTH" -F "photo=@$f;type=image/jpeg" "$@" "$BASE/api/lr/galleries/$g/photos"
}

# Admin pages need a signed-in admin (lib/admin/auth.ts). The suite uses its own
# account (E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD in .env.local, created with
# npm run admin-user -- create). It's in ADMIN_EMAILS only locally, and local
# development doesn't require a second factor, so a password sign-in is enough.
ADMIN_JAR="$TMP/admin-jar"
admin_sign_in() { # jar → HTTP status
  curl -s -o /dev/null -w '%{http_code}' -c "$1" -H 'Content-Type: application/json' -H "Origin: $BASE" \
    -d "$(jq -n --arg e "$E2E_EMAIL" --arg p "$E2E_PW" '{email:$e,password:$p}')" "$BASE/api/auth/sign-in/email"
}
if [ -z "$E2E_EMAIL" ] || [ -z "$E2E_PW" ]; then
  echo "Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD in .env.local (and add the email to ADMIN_EMAILS there)."; exit 1
fi
expect "e2e admin signs in" 200 "$(admin_sign_in "$ADMIN_JAR")"

echo "A. Plugin API"
expect "no token → 401" 401 "$(code -X POST "$BASE/api/lr/galleries")"
G=$(new_gallery '{"title":"E2E Family","description":"Test gallery","allowDownloads":false,"showNames":false}')
GID=$(echo "$G" | jq -r .id); SLUG=$(echo "$G" | jq -r .slug)
expect_match "create gallery → 16-char slug" '^[A-Za-z0-9]{16}$' "$SLUG"
expect_match "gallery url" "/g/$SLUG\$" "$(echo "$G" | jq -r .url)"
P1=$(upload "$GID" "$TMP/a.jpg" -F 'alt=First test photo' -F 'capturedAt=2026-06-01T10:00:00Z')
P2=$(upload "$GID" "$TMP/b.jpg" -F 'alt=Second test photo' -F 'caption=Hello' -F 'capturedAt=2026-06-01T11:00:00Z')
PID1=$(echo "$P1" | jq -r .id); PID2=$(echo "$P2" | jq -r .id)
expect_match "upload → gp id" '^gp[A-Za-z0-9]{14}$' "$PID1"
expect_match "photo url" "/g/$SLUG/$PID1\$" "$(echo "$P1" | jq -r .url)"
SRC1=$(echo "$P1" | jq -r .src)
expect_no_match "blob path doesn't contain the slug" "$SLUG" "$SRC1"
expect_match "blob path under galleries/" '/galleries/' "$SRC1"
R=$(curl -s -H "$AUTH" -F "photo=@$TMP/c.jpg;type=image/jpeg" -F 'alt=First, replaced' "$BASE/api/lr/gallery-photos/$PID1")
expect "replace keeps id" "$PID1" "$(echo "$R" | jq -r .id)"
SRC1B=$(echo "$R" | jq -r .src)
[ "$SRC1" != "$SRC1B" ] && pass "replace → new src" || fail "replace → new src"
sleep 2
expect "old blob removed" 404 "$(code "$SRC1")"
expect "unknown gallery upload → 404" 404 "$(code -H "$AUTH" -F "photo=@$TMP/a.jpg;type=image/jpeg" "$BASE/api/lr/galleries/00000000-0000-0000-0000-000000000000/photos")"
U=$(curl -s -X PUT -H "$AUTH" -H 'Content-Type: application/json' -d '{"title":"E2E Family renamed","description":null,"allowDownloads":false,"showNames":false}' "$BASE/api/lr/galleries/$GID")
expect "update title" "E2E Family renamed" "$(echo "$U" | jq -r .title)"
expect "update keeps slug" "$SLUG" "$(echo "$U" | jq -r .slug)"
N=$(curl -s -X POST -H "$AUTH" "$BASE/api/lr/galleries/$GID/new-link")
SLUG2=$(echo "$N" | jq -r .slug)
[ -n "$SLUG2" ] && [ "$SLUG2" != "$SLUG" ] && pass "new link → new slug" || fail "new link → new slug"
expect "lr comments accepts gp ids" 200 "$(code -H "$AUTH" "$BASE/api/lr/comments?ids=$PID1")"
expect "lr favorites counts" 0 "$(curl -s -H "$AUTH" "$BASE/api/lr/favorites?ids=$PID1,$PID2" | jq -r ".counts.$PID1")"
expect "portfolio comment API ignores gp ids" 404 "$(code "$BASE/api/photos/$PID1/comments")"
D=$(curl -s -X DELETE -H "$AUTH" "$BASE/api/lr/gallery-photos/$PID2")
expect "delete photo" true "$(echo "$D" | jq -r .ok)"
expect "delete photo again is ok" true "$(curl -s -X DELETE -H "$AUTH" "$BASE/api/lr/gallery-photos/$PID2" | jq -r .ok)"

# ── Later parts are appended by later tasks ─────────────────────────────
PARTS_DIR="$ROOT/scripts/e2e/galleries.d"
if [ -d "$PARTS_DIR" ]; then
  for part in "$PARTS_DIR"/*.sh; do
    [ -f "$part" ] && . "$part"
  done
fi

echo "Cleanup"
delete_created
LEFT=$(curl -s -H "$AUTH" "$BASE/api/lr/galleries/$GID" -o /dev/null -w '%{http_code}')
expect "gallery gone after delete" 404 "$LEFT"
# Only this run's galleries are checked: real galleries share the database and Blob store.
IDS=$(tr '\n' ',' < "$ALL_CREATED")
STATE=$(cd "$ROOT" && npx --no-install dotenv -e .env.local -- node --input-type=module -e '
  import { neon } from "@neondatabase/serverless";
  import { list } from "@vercel/blob";
  const ids = process.argv[1].split(",").filter(Boolean);
  const sql = neon(process.env.DATABASE_URL);
  const [g] = await sql`select count(*)::int n from galleries where id::text = any(${ids})`;
  const [p] = await sql`select count(*)::int n from gallery_photos where gallery_id::text = any(${ids})`;
  let blobs = 0;
  for (const id of ids) blobs += (await list({ prefix: `galleries/${id}/` })).blobs.length;
  console.log(`${g.n}/${p.n}/${blobs}`);' "$IDS" 2>/dev/null)
expect "this run left no galleries, photos or blobs (galleries/photos/blobs)" "0/0/0" "$STATE"

# The run's calls were logged for /admin/lightroom (lib/lr-log.ts): take them out of the real log.
# Since the run started: rows for its galleries, or for none / no-longer-existing ones.
# A real publish meanwhile names a live gallery, so it stays.
sleep 2
LOGLEFT=$(cd "$ROOT" && npx --no-install dotenv -e .env.local -- node --input-type=module -e '
  import { neon } from "@neondatabase/serverless";
  const [ids, since] = [process.argv[1].split(",").filter(Boolean), process.argv[2]];
  const sql = neon(process.env.DATABASE_URL);
  await sql`delete from lr_events where at >= ${since} and (
    gallery_id::text = any(${ids}) or gallery_id is null or not exists (select 1 from galleries g where g.id = gallery_id))`;
  const [r] = await sql`select count(*)::int n from lr_events where gallery_id::text = any(${ids})`;
  console.log(r.n);' "$IDS" "$RUN_STARTED" 2>/dev/null)
expect "this run left nothing in the Lightroom log" 0 "$LOGLEFT"

admin_sign_out; rm -rf "$TMP"; trap - EXIT
if [ "$FAILED" = 0 ]; then echo "ALL GALLERY CHECKS PASSED"; else echo "SOME GALLERY CHECKS FAILED"; exit 1; fi
