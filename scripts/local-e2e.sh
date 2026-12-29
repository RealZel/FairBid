#!/usr/bin/env bash
# Optional fallback for a local official Convex backend binary, no cloud deployment.
set -euo pipefail
cd "$(dirname "$0")/.."
binary="${CONVEX_BINARY:-}"
if [ -z "$binary" ]; then
 binary=$(find "$HOME/.cache/convex/binaries" -name convex-local-backend -type f | head -1)
fi
test -x "$binary" || { echo "Install the local Convex backend first or set CONVEX_BINARY"; exit 1; }
mkdir -p .convex
sandbox=$(mktemp -d .convex/e2e-XXXXXXXX)
secret=$(openssl rand -hex 32); instance="fairbid-e2e"
key=$("$binary" keygen admin-key --instance-name "$instance" --instance-secret "$secret")
export CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3210
export CONVEX_SELF_HOSTED_ADMIN_KEY="$key"
export VITE_CONVEX_URL="$CONVEX_SELF_HOSTED_URL"
"$binary" --interface 127.0.0.1 --port 3210 --site-proxy-port 3211 --instance-name "$instance" --instance-secret "$secret" --local-storage "$sandbox/storage" --disable-beacon "$sandbox/database.sqlite3" >"$sandbox/backend.log" 2>&1 &
backendpid=$!
trap 'kill "$backendpid" "${vitepid:-}" 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl --noproxy '*' -sf http://127.0.0.1:3210/version >/dev/null && break; sleep 1; done
curl --noproxy '*' -sS http://127.0.0.1:3210/version
npx convex dev --once --typecheck enable --tail-logs disable
npm test
VITE_SENTRY_DSN=http://public@127.0.0.1:7777/1 npm run dev -- --host 127.0.0.1 >"$sandbox/vite.log" 2>&1 & vitepid=$!
for i in $(seq 1 30); do curl --noproxy '*' -sf http://127.0.0.1:5173 >/dev/null && break; sleep 1; done
node tests/live.mjs
