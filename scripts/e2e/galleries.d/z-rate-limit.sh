# Part Z: comment rate limit. Runs last: it uses up this IP's comment allowance for 10 minutes.
# Uses the gallery, cookie jar and photo from part B (RL_*). Sourced by galleries.sh.

echo "Z. Rate limit"
# 5 comments per 10 minutes per visitor and IP (one posted in part B).
for i in 2 3 4 5; do curl -s -o /dev/null -b "$RL_JAR" -H 'Content-Type: application/json' -d "{\"body\":\"c$i\"}" "$RL_API/photos/$RL_PHOTO/comments"; done
expect "6th comment → 429" 429 "$(code -b "$RL_JAR" -H 'Content-Type: application/json' -d '{"body":"c6"}' "$RL_API/photos/$RL_PHOTO/comments")"

