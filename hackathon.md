# Hackathon log

- **Project:** FairBid
- **Event:** Build Break
- **What it does:** FairBid is a synthetic auction app with live bidding, bounded abuse controls, atomic winner selection, auditable state transitions and idempotent simulated settlement.
- **Live app:** not deployed
- **Repo:** https://github.com/RealZel/FairBid
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-29T18:07:06Z
- **Last updated:** 2026-12-29T19:41:34+00:00

## Partner evidence

- **Convex:** Transactional auction schema, indexed bid/request/order checks, restricted mutations, real-time query and synthetic load action (`convex/schema.ts`, `convex/auction.ts`, `convex/lab.ts`, `src/main.tsx`).
- **Sentry:** Real React SDK integrated to capture a handled simulated lost-settlement-acknowledgement exception and redact event fields; no public dashboard verified (`src/main.tsx`, `package.json`, `tests/live.mjs`, `evidence/sentry-local-envelope.json`).

## Log

### 2026-12-29

- Implemented a new React/TypeScript interface for a rare-item auction sandbox, invitation-based participants, synthetic integrity lab, and server-ordered audit ledger.
- Local official Convex self-hosted binary deployed the actual functions. Seven Convex contract tests passed; the frontend TypeScript and production Vite bundle compiled. See `tests/auction.test.ts`.
- Payment is simulated; no NFTs/assets, exchange, or actual funds move. Anti-bot controls are limited demo defenses, not bot-proof identity verification.
- No public live app or real cloud deployment is currently configured. Sentry partner delivery is pending an authorized project/DSN.
- Full synthetic stress qualification: 100, 250, 500 and 1,000 bids against the actual local Convex service. The 1,000-bid run processed 1060 total operations in 10.031s: 250 unverified rejects, 17 burst requests rate-limited, 20 replayed bids, one winning simulated order and 19 safe settlement replays. Every run matched the highest expected eligible amount. Batches max 25 concurrency, not 1,000 simultaneous users. (`evidence/local-stress.json`).
- Actual Chromium browser E2E passed desktop and mobile, including independent guest invitation, realtime owner update, access restriction, exact bid replay, settlement lost-ack recovery and audit ledger, with no page errors (`evidence/browser-summary.json`).
- Configured Sentry SDK event went to the local HTTP test collector and verified no user/request/context/breadcrumb details or invitation secret; SDK IP inference is disabled. This proves SDK transport and payload sanitation locally, not the public Sentry dashboard (`evidence/sentry-local-envelope.json`).

- Prepared the official public GitHub repository for Build Break; the initial code and local test evidence are published here, without secrets or private data. External cloud deployment is still pending.
