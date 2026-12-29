# FairBid deployment and release acceptance

This runbook targets **only the existing authorized FairBid instance** on the
Raspberry Pi. It does not configure SSH, start new services, alter system
firewalls, or touch any unrelated applications. Keep the existing working
version available for rollback.

## Before changing the live service

1. Confirm the approved source and public URL:
   `https://github.com/RealZel/FairBid`, branch `main`;
   `https://fairbid.neuroweather.space:86/`.
2. Inspect the existing FairBid service, static directory, reverse proxy and
   Convex deployment configuration. Record the current deployed commit, retain
   the current frontend, and prepare the previous Convex source for rollback.
   Use the existing authorized administrative connection. Never print keys,
   copy environment files into Git, or expose administrative routes.
3. Stage the new commit in a separate clean checkout; do not overwrite the
   active site. Run `npm ci` and `npm test`. This release adds an internal
   reconciliation query and does not change the database schema.
4. Use the existing authorized self-hosted Convex admin environment to validate
   and deploy the functions (the tested command is
   `npx convex dev --once --typecheck enable --tail-logs disable` with
   `CONVEX_SELF_HOSTED_URL` and `CONVEX_SELF_HOSTED_ADMIN_KEY` set by the
   operator). Ensure those variables point only to the FairBid backend. Do not
   initialize a new deployment or reset an existing database.

## Build and switch the static frontend

In the staged clean checkout with the production browser environment configured:

```bash
export VITE_CONVEX_URL=https://fairbid.neuroweather.space:86
# Set only the authorized public VITE_SENTRY_DSN if configured.
node scripts/release.mjs build
git rev-parse HEAD
```

The build automatically sets the public Sentry release label to the exact Git commit and produces `dist/fairbid-release.json`: source commit, source tree and
SHA-256 of every static file. Retain a copy of that manifest on the trusted
deployment operator's machine **outside** the public directory. It contains no
environment values or secrets. Deploy the entire `dist/` directory, including
the manifest, using the existing controlled release mechanism. Switch the static
directory atomically where possible, preserving the prior version. Keep TLS
and the existing restrictive CSP; if enabling Sentry, allow only its exact
authorized ingestion origin. Configure the manifest and HTML to revalidate so
old caches are not mistaken for the new build.

## Verify the actual public site

From a clean checkout containing the exact deployed commit:

```bash
node scripts/release.mjs verify https://fairbid.neuroweather.space:86/ "$(git rev-parse HEAD)"
# Stronger check against an independently retained trusted build manifest:
node scripts/release.mjs verify https://fairbid.neuroweather.space:86/ "$(git rev-parse HEAD)" /path/to/trusted-fairbid-release.json
```

The verifier checks normal TLS, expected Git source tree, real image/JS/CSS MIME
types, root HTML and every listed byte hash. A self-reported manifest alone is
not signed provenance: compare with the retained trusted manifest for the
stronger check. Static verification does not test the backend.

Next use the public site in two separate browser contexts. Make one synthetic
bid, invite a guest, bid higher, observe realtime price, replay, close and settle
with the lost-ack fault, then run one **100-bid** lab. Confirm ten checks pass,
download its report, and inspect `reportVersion: 2` and reconciliation counts.
Check desktop and mobile, HTTPS/WebSocket, and no console errors. If configured,
verify the sanitized lost-ack event in the actual Sentry dashboard. Do not
run repeated high-load tests against the public service. The full 1,000-bid
qualification is reproduced in the isolated local integration suite.

If any acceptance test fails, roll back **only FairBid** frontend and the
corresponding backend code using the previously recorded approved release
procedure. Never delete or reset live data as a rollback strategy.
