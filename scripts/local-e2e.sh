#!/usr/bin/env bash
# Optional fallback for a local official Convex backend binary, no cloud deployment.
set -euo pipefail
# Convex CLI source disables its vendor telemetry in CI; the direct backend
# must not inherit any Sentry DSN. The browser test uses only a loopback sink.
export CI=1
unset VERCEL
export SENTRY_DSN=""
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
convex_port="${FAIRBID_CONVEX_PORT:-3210}"
site_port="${FAIRBID_SITE_PORT:-3211}"
frontend_port="${FAIRBID_FRONTEND_PORT:-5173}"
export FAIRBID_SENTRY_PORT="${FAIRBID_SENTRY_PORT:-7777}"
export FAIRBID_FRONTEND_URL="http://127.0.0.1:$frontend_port"
export CONVEX_SELF_HOSTED_URL="http://127.0.0.1:$convex_port"
export CONVEX_SELF_HOSTED_ADMIN_KEY="$key"
export VITE_CONVEX_URL="$CONVEX_SELF_HOSTED_URL"
"$binary" --interface 127.0.0.1 --port "$convex_port" --site-proxy-port "$site_port" --instance-name "$instance" --instance-secret "$secret" --local-storage "$sandbox/storage" --disable-beacon "$sandbox/database.sqlite3" >"$sandbox/backend.log" 2>&1 &
backendpid=$!
trap 'kill "$backendpid" "${vitepid:-}" 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl --noproxy '*' -sf "$CONVEX_SELF_HOSTED_URL/version" >/dev/null && break; sleep 1; done
curl --noproxy '*' -sS "$CONVEX_SELF_HOSTED_URL/version"
npx convex dev --once --typecheck enable --tail-logs disable
npm test
export VITE_SENTRY_DSN="http://public@127.0.0.1:$FAIRBID_SENTRY_PORT/1"
npm run build
npm run preview -- --host 127.0.0.1 --port "$frontend_port" --strictPort >"$sandbox/vite.log" 2>&1 & vitepid=$!
for i in $(seq 1 30); do curl --noproxy '*' -sf "$FAIRBID_FRONTEND_URL" >/dev/null && break; sleep 1; done
node tests/live.mjs
