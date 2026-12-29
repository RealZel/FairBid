# Hackathon log

- **Project:** FairBid
- **Event:** Build Break
- **What it does:** FairBid is a synthetic auction app with live bidding, bounded abuse controls, atomic winner selection, auditable state transitions and idempotent simulated settlement.
- **Live app:** https://fairbid.neuroweather.space:86/
- **Repo:** https://github.com/RealZel/FairBid
- **Frontend:** Production Vite build served over trusted HTTPS
- **Convex deployment:** Official self-hosted Convex backend; public restricted WebSocket at the live app origin (contest acceptance pending confirmation)
- **Components:** none
- **Partner stack:** convex, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, realtime queries, scheduled mutations
- **Auth:** short-lived invitation and scoped capability sessions (demo only, not verified identities)
- **AI models:** none
- **Started:** 2026-12-29T18:07:06Z
- **Last updated:** 2026-12-29T21:39:10Z

## Partner evidence

- **Convex:** Transactional auction schema, indexed bid/request/order checks, restricted mutations, real-time query and synthetic load action (`convex/schema.ts`, `convex/auction.ts`, `convex/lab.ts`, `src/main.tsx`).
- **Sentry:** Real React SDK integrated to capture a handled simulated lost-settlement-acknowledgement exception and redact event fields; live public event verified as FAIRBID-1 through authenticated Sentry issue and exact event ID lookup (`src/main.tsx`, `evidence/sentry-cloud-verification.json`).

## Log

### 2026-12-29

- Implemented a new React/TypeScript interface for a rare-item auction sandbox, invitation-based participants, synthetic integrity lab, and server-ordered audit ledger.
- Local official Convex self-hosted binary deployed the actual functions. Seven Convex contract tests passed; the frontend TypeScript and production Vite bundle compiled. See `tests/auction.test.ts`.
- Payment is simulated; no NFTs/assets, exchange, or actual funds move. Anti-bot controls are limited demo defenses, not bot-proof identity verification.
- At this local development stage, no public live app was configured. Sentry partner delivery is pending an authorized project/DSN.
- Full synthetic stress qualification: 100, 250, 500 and 1,000 bids against the actual local Convex service. The 1,000-bid run processed 1060 total operations in 10.031s: 250 unverified rejects, 17 burst requests rate-limited, 20 replayed bids, one winning simulated order and 19 safe settlement replays. Every run matched the highest expected eligible amount. Batches max 25 concurrency, not 1,000 simultaneous users. (`evidence/local-stress.json`).
- Actual Chromium browser E2E passed desktop and mobile, including independent guest invitation, realtime owner update, access restriction, exact bid replay, settlement lost-ack recovery and audit ledger, with no page errors (`evidence/browser-summary.json`).
- Configured Sentry SDK event went to the local HTTP test collector and verified no user/request/context/breadcrumb details or invitation secret; SDK IP inference is disabled. This proves SDK transport and payload sanitation locally, not the public Sentry dashboard (`evidence/sentry-local-envelope.json`).

- Prepared the official public GitHub repository for Build Break; the initial code and local test evidence are published here, without secrets or private data. External deployment was still pending at this stage.

### 2026-12-29 - working tree

- Audited the published baseline `37a58906012f4e34d9627228d79978edebfd9a59`. Fixed reusable invitations, raw stored capabilities, expiry state and cleanup, owner-level lab quota, client refresh/pending-request handling, strict cent parsing, error messaging, and test result verification. Convex features used: indexed queries, atomic mutations, actions, scheduled mutations (`convex/schema.ts`, `convex/auction.ts`, `convex/lab.ts`, `src/main.tsx`).
- Re-ran on a fresh official local Convex backend and configured production Vite build: 13/13 contract tests passed, 17/17 browser checks passed, no page errors or external browser requests. All four synthetic workloads satisfied all 8 explicit invariants; 1,060 operations took 11.453s for 1,000 bids. Actual results: one order, one settlement write, 19 safe settlement replays, 20 exact bid replays, 250 unverified rejects and 17 burst-limited requests. Max concurrent batch 25; no real payment or NFT movement. (`evidence/local-stress.json`, `evidence/browser-summary.json`, `tests/auction.test.ts`, `tests/live.mjs`).
- The real Sentry SDK emitted sanitized payload to the loopback test receiver with IP inference disabled. Disabled CLI vendor telemetry and blocked non-loopback HTTP/WebSocket requests in this local test. No public Sentry dashboard delivery or cloud deployment verified. npm audit on exact lockfile reported zero known vulnerabilities at the scan time (`evidence/sentry-local-envelope.json`, `evidence/dependency-audit.json`, `evidence/audit-report.md`).

### 2026-12-29 — public self-hosted deployment

- Deployed exact source commit `a30f21388cdcd06e468cd85676e5b4223421468e` to an authorized isolated self-hosted Convex backend and published the production frontend at https://fairbid.neuroweather.space:86/. Valid public HTTPS certificate and restricted WebSocket route; raw backend ports and administrative HTTP routes are not publicly exposed.
- Chromium smoke test over the live public HTTPS origin: verified session, accepted synthetic bid, detected duplicate request, closed sandbox, simulated a lost settlement acknowledgement, ledger showed one simulated order and charge, mobile view had no horizontal overflow, zero page errors. See `evidence/public-smoke.json`. No DNS bypass of TLS validation, actual funds, asset transfer, or public Sentry dashboard delivery.
- Remaining submission work: confirm self-hosted Convex acceptance and entrant eligibility, verify authorized Sentry cloud event delivery, prepare submission and demo narrative.


### 2026-12-29 - cyberpunk redesign and integrity qualification (working tree)

- Redesigned the real UI around an original pixel-art waterfront city at sunset, compact live bidding and a separate illustrated integrity lab; added live minimum following, recent bids, mobile navigation, explicit settlement state and session recovery (`src/main.tsx`, `src/style.css`, `public/art/`).
- Reproduced an exhausted internal Convex retry budget on a hot burst participant. Isolated the rate-limit actor, bounded the idempotent retry loop and preserved exact bid/settlement arguments (`convex/lab.ts`); no backfilled or fabricated test outcomes.
- Fresh isolated official Convex run passed 15/15 contract tests, 23/23 browser checks and all eight invariants at 100, 250, 500, and 1,000 bids. The 1,000-bid workload processed 1,060 logical operations in 38.880 s with 250 unverified rejects, 12 burst limits, 20 bid replays, one simulated order and 19 settlement replays. The 500-bid run recovered two additional retries. Real SDK sanitized envelope and npm audit (0 known advisories) verified locally (`evidence/`).
- Prepared an evidence-based judge walkthrough and submission copy (`SUBMISSION.md`) and confirmed the previous public HTTPS URL responds HTTP 200. At this local test stage the redesign awaited public deployment; Sentry dashboard delivery, entrant eligibility and final submission remain pending.

### 2026-12-29 — public deployment of cyberpunk redesign

- Deployed exact source commit `003d9810853a1ba706a698307593ae4b85c326b1`: reran 15/15 contract tests, compiled production Vite bundle, typechecked and pushed updated Convex functions.
- Independent Chromium verified both original art assets, 320/390 px layouts without overflow, host verification and persistence, bid validation and replay, one-use invitation, guest realtime bid and owner price update, guest close restriction, and one simulated order after lost acknowledgement. Public 100-bid lab completed 160 logical operations in 8.81 seconds, all eight invariants passed, zero browser page errors and external requests. See `evidence/public-redesign-smoke.json`.
- At this deployment stage the Sentry SDK was disabled pending authorized project setup; contest acceptance of self-hosted Convex, entrant eligibility and submission were not yet confirmed.

### 2026-12-29 — verified Sentry cloud integration

- Account owner authorized an error-only React project through the official Sentry handoff and approved deployment. Added exact nonidentifying environment and source release metadata to the restricted event, with client reports disabled. Reran 15/15 contract tests and production build.
- Published source revision `21cfd02dd86f8ffd06620a01412d45467e1f1b16` with authorized public DSN and exact ingestion origin in CSP. Actual Chromium browser triggered a single handled lost-ack fault, received HTTP 200, and authenticated Sentry CLI found issue FAIRBID-1 and exact matching event ID, one occurrence. Confirmed one simulated order, no user/request/breadcrumb/context/stacktrace, IP inference disabled, zero unexpected external requests and page errors. See `evidence/sentry-cloud-verification.json`.
- No real assets or payments; no tracing, logging, session replay or source-map upload. Public demo uses Convex and Sentry with actual measured evidence; entrant eligibility, self-hosted Convex contest acceptance and final submission remain unresolved.

### 2026-12-29 — full reconciliation and observatory (working tree)

- Replaced the Integrity Lab artwork with an original pixel-art observatory in the same waterfront city and added a compact reconciliation summary, versioned 10/10 result, and downloadable synthetic audit report (`public/art/integrity-vault.png`, `src/main.tsx`, `src/style.css`).
- Added an independent bounded internal Convex query that reconciles all stored lab bids, requests, participants, audit entries, and the expected winning participant/order. A deliberate-corruption fixture tests detecting inconsistent early events outside the displayed 100-event window (`convex/auction.ts`, `convex/lab.ts`, `tests/auction.test.ts`).
- Actual isolated Convex validation: 16/16 contract tests, 25/25 browser checks, no page errors or outside browser requests. All four 100/250/500/1,000-bid runs passed ten checks. The largest completed 1,060 logical operations in 42.224 s, reconciled 1,008 stored requests, 163 accepted bids, 166 audit events and one order; 250 unverified attempts rejected, 12 burst requests limited, 20 bid replays, 19 settlement replays, one extra safe retry. Repeated the browser suite with the new art and checked the mobile lab at 320/390 px. Local Sentry SDK envelope remained sanitized; fresh npm audit on exact lockfile reported zero known advisories (`evidence/reconciliation-audit.md`, `evidence/local-stress.json`, `evidence/browser-summary.json`, `tests/live.mjs`).
- Prepared a clean-checkout static release manifest and verification script (expected Git tree, MIME types and exact file hashes), plus isolated deployment/rollback instructions (`scripts/release.mjs`, `DEPLOYMENT.md`). Verified the manifest locally against all six files, intentionally changed bundled JavaScript and confirmed verification rejected it, then restored it and passed again. Rechecked public Build Break FAQ and preserved the separately verified public deployment of revision 003d981.
- Earlier benchmark evidence is preserved in the respective historical Git commits; the latest local evidence files reflect the new runs. At this local test stage the new release awaited public deployment. Cloud Sentry delivery had been verified for revision 21cfd02; final submission was pending.

### 2026-12-29 — public reconciliation release

- Deployed exact source revision `e57de8b4251400c3587e609e2482bafaf7e11786`, 16/16 contract tests, typechecked functions, trusted manifest verified six file hashes and root HTML (including new observatory art); normal TLS and cache revalidation.
- Public Chromium verified 320/390 px no horizontal overflow, independent two-client auction, one-use invitation, realtime price, guest authorization, bid replay and one simulated order after lost acknowledgement. New artwork decoded at its full 1536×1024 dimension; 100-bid lab ran 160 logical operations in 7.669 s with all ten checks passing, downloadable report verified counts 108 requests/101 participants/14 accepted bids/17 audit rows/1 order.
- Public Sentry emitted one new sanitized lost-ack event; HTTP 200 and matching event/release retrieved from the authorized account. No real funds, unexpected external requests or page errors. Evidence in `evidence/public-reconciliation-smoke.json`. Larger workloads are separately tested locally.
