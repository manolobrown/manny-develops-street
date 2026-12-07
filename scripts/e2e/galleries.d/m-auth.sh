# Part M: admin sign-in and the checks behind it. Sourced by galleries.sh.
# Runs late: its failed sign-ins trip the sign-in rate limit for a minute.

echo "M. Admin sign-in"
expect "signed out: admin redirects to sign-in" 307 "$(code "$BASE/admin")"
expect_match "…keeping where you were going" 'next=%2Fadmin%2Fgalleries' "$(curl -s -o /dev/null -w '%{redirect_url}' "$BASE/admin/galleries")"
expect "sign-in page is public" 200 "$(code "$BASE/admin/login")"
expect "signed in: dashboard opens" 200 "$(code -b "$ADMIN_JAR" "$BASE/admin")"
expect "security page opens" 200 "$(code -b "$ADMIN_JAR" "$BASE/admin/security")"
expect "auth endpoints are up" 200 "$(code "$BASE/api/auth/ok")"

# A forged cookie gets past the proxy's cookie check but not the real one.
FORGED="mp_admin.session_token=forged.value"
expect_match "forged cookie: admin page sends you to sign-in" '/admin/login' "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -b "$FORGED" "$BASE/admin/galleries")"
expect "forged cookie: upload route refuses" 401 "$(code -X POST -b "$FORGED" -H 'Content-Type: application/json' -d '{}' "$BASE/admin/upload")"
expect "forged cookie: delete route refuses" 401 "$(code -X POST -b "$FORGED" --data-urlencode "confirm=x" "$BASE/admin/galleries/00000000-0000-0000-0000-000000000000/delete")"

# ?next= can only point inside the admin.
SAFE=$(curl -s -b "$ADMIN_JAR" -o /dev/null -w '%{redirect_url}' "$BASE/admin/login?next=//evil.com")
expect_match "next=//evil.com is ignored" '/admin$' "$SAFE"

# No sign-up: accounts come only from the command line.
expect_match "sign-up is disabled" '^(400|401|403|404)$' "$(code -X POST -H 'Content-Type: application/json' -H "Origin: $BASE" \
  -d '{"email":"intruder@example.com","password":"correct-horse-battery","name":"x"}' "$BASE/api/auth/sign-up/email")"

# Wrong passwords are refused, then rate-limited (5 a minute).
J="$TMP/bad-jar"
bad() { curl -s -o /dev/null -w '%{http_code}' -c "$J" -H 'Content-Type: application/json' -H "Origin: $BASE" \
  -d "$(jq -n --arg e "$E2E_EMAIL" '{email:$e,password:"definitely-not-it-123"}')" "$BASE/api/auth/sign-in/email"; }
expect "wrong password is refused" 401 "$(bad)"
LAST=""; for _ in 1 2 3 4 5; do LAST=$(bad); done
expect "repeated wrong passwords are rate-limited" 429 "$LAST"

# Signing out ends the session for real.
S2="$TMP/second-jar"
# The rate limit is per IP and path; wait it out before signing in again.
sleep 61
expect "second session signs in" 200 "$(admin_sign_in "$S2")"
curl -s -o /dev/null -X POST -b "$S2" -H "Origin: $BASE" "$BASE/api/auth/sign-out"
expect "after sign-out the old cookie is refused" 401 "$(code -X POST -b "$S2" -H 'Content-Type: application/json' -d '{}' "$BASE/admin/upload")"
