# FairBid

**Fair by design.** A synthetic auction application for rare digital collectibles and physical items, with live multi-browser bidding, transparent server-ordered bid history, bounded abuse controls, and simulated idempotent settlement.

**Built for the [Build Break hackathon](https://buildbreak.sh/) using Convex and Sentry.**

**[Open the live FairBid sandbox](https://fairbid.neuroweather.space:86/).** The prototype is hosted over HTTPS with an official self-hosted Convex backend. All bids and payments are synthetic; no real funds or assets move. Sentry cloud delivery remains pending.

This project is a Build Break prototype. It is not a real NFT marketplace, payment processor, identity verification service, bot-proof platform, decentralized ledger or production-ready auction.

![FairBid local auction interface](evidence/desktop-auction.png)

## Why this matters

A high-demand auction can face rapid attempts from scripts, multiple clicks, retries after a lost response and competing settlement requests. FairBid makes these risks observable. It combines a responsive React interface with Convex transactions that select a single highest accepted bid and preserve one simulated order even when the settlement call is retried.

## Run locally

Requires Node.js 22+ and npm. No paid services, wallet, cryptocurrency or real payment is required.

```bash
npm ci
CONVEX_AGENT_MODE=anonymous npx convex dev
# In another terminal, with the VITE_CONVEX_URL written by Convex:
npm run dev
```

Open the URL Vite prints. The dashboard has three sections:
- **Live auction**: create a private sandbox, solve the explicitly labeled demo challenge, place and replay a bid, invite another browser using a five-minute, single-use capability link, observe the real-time price, close and settle as the sandbox owner.
- **Integrity lab**: run bounded synthetic workloads of 100, 250, 500 or 1,000 bid actions, then inspect actual outcome counters, verification rejects, extra burst throttling, duplicate bid replays, one winning order and settlement retries.
- **Audit ledger**: inspect up to 100 most recent server-ordered accepted bids and state changes.

The local lab submits batches of up to 25 concurrent calls, followed by 20 burst calls, 20 duplicate-bid replays and 20 concurrent settlement calls. The number of accepted bids may vary because concurrent arrival is intentionally not ordered; the expected final winning amount and unique settlement are deterministic for the supplied synthetic workload. The lab tests our own sandbox only.

## Sentry integration (optional)

Set `VITE_SENTRY_DSN` to an authorized Sentry browser DSN in `.env.local`; restart or rebuild the frontend. Never place a Sentry auth token in a browser environment variable. The **Simulate lost settlement acknowledgement** option after closing the sandbox creates one simulated order, deliberately throws a handled synthetic lost-ack error, captures the sanitized fault via the real Sentry SDK, then retries the same settlement. The retry must not create another order. No user identification, participant or owner token, invitation link, request payload, breadcrumb, or stack is sent by the configured event filter.

With no DSN, telemetry is disabled. Local evidence of SDK transport is not proof of delivery to a real Sentry project; after authorized deployment, verify the event in the actual Sentry dashboard.

## Transaction model and controls

- All amounts are safe integer cents and constrained to a finite range. A bid must meet the floor or exceed the current bid by at least $1.
- Convex mutations atomically update the highest bid, accepted bid record, deduplicated request record and audit sequence. The first accepted equal-value bid takes precedence; equal or lower subsequent bids are rejected under the minimum-increment rule.
- The server issues separate random bearer capabilities for the sandbox host and each participant. Only SHA-256 digests are retained in application tables; raw capabilities are held in browser tab session storage (not local storage), and invitation links use URL fragments, cleared before the join request. An invitation expires after five minutes and is atomically consumed on one successful redemption. Only the host can create invitations, up to 39 issued per sandbox. Each sandbox has at most 40 participants including the host. A guest cannot close, settle, access another auction, or view owner credentials. These are demo capability sessions, not real identity authentication.
- Demo verification allows at most 3 incorrect challenge attempts. There is a per-participant budget of 8 fresh bid requests per 60 seconds; exact recorded replay keys reuse the original accepted/rejected outcome even after rate limiting. A reused recorded key with a different amount is rejected. Invalid input, new requests arriving after expiry/close, and rate-limited requests are not persisted; the latter are transient and may be retried after the window with the same key. The browser preserves an unconfirmed bid's exact key and amount through reload in the same tab, and requires at most two decimal places.
- Sandbox creation and synthetic lab execution have transactional global hourly caps (120 sandbox creations and 12 lab runs); the lab additionally requires a host capability and permits up to four runs per sandbox. The owner and global budget changes occur in the same transaction. These protect the prototype resource envelope; deliberate hostile use can still exhaust shared capacity. A public production design needs real identity/risk controls and per-network/session protection.
- Early closing is restricted to the host. Bid acceptance stops when the auction closes or reaches its server-set 30-minute expiry. A scheduled mutation closes auctions at expiry, and settlement also atomically finalizes an expired auction if the scheduled task has not executed yet. Settlement requires a winner; an expired auction with no bids is closed with no order. Each synthetic sandbox and its related records are scheduled for deletion after 24 hours in bounded per-auction batches.
- Settlement uses one indexed order per auction and a stable payment key; order and simulated charge are represented by a single atomic ledger write. There are no external payment calls. A real gateway integration requires gateway idempotency, webhook verification, reconciliation and PCI/legal review.
- The audit is application append-only (no edit endpoint), but not a cryptographically immutable blockchain. Database operators are trusted.

## Tests

```bash
npm test
# VITE_CONVEX_URL must point to a configured local or authorized HTTPS Convex deployment.
npm run build
```

The test harness executes original Convex functions with official Convex testing utilities. For the full integration and synthetic stress test against a separately running local Convex backend plus the browser:
```bash
# With the local Convex backend running, use this DSN ONLY for the test receiver.
VITE_CONVEX_URL=http://127.0.0.1:3210 VITE_SENTRY_DSN=http://public@127.0.0.1:7777/1 npm run build
npm run preview -- --host 127.0.0.1 --port 5173 --strictPort
# In another terminal:
VITE_CONVEX_URL=http://127.0.0.1:3210 node tests/live.mjs
```
The browser test uses npm-distributed Chromium and a local-only HTTP envelope receiver. A fallback local-only test script for an existing official Convex backend binary is in `scripts/local-e2e.sh`. It sets CI mode to disable the Convex CLI's vendor telemetry, explicitly blanks the backend Sentry DSN, disables its beacon and requires a loopback-only browser test including HTTP/WebSocket routing. Use `CONVEX_BINARY` and optional `FAIRBID_CONVEX_PORT`, `FAIRBID_SITE_PORT`, `FAIRBID_FRONTEND_PORT`, `FAIRBID_SENTRY_PORT` to select an isolated local instance. This audit changed demo schema and capability hashing; use a fresh development database (do not delete or migrate an existing database without review). Evidence files are actual generated test outputs in `evidence/`.

## Deployment checklist

- [ ] Obtain owner approval and verify Build Break eligibility, rules and submission deadline.
- [x] Deploy the actual functions to an authorized self-hosted Convex instance; verify public WebSocket queries, actions and mutations. Contest acceptance of self-hosted Convex remains to be confirmed.
- [ ] Create/configure authorized Sentry project and DSN; verify actual handled fault in Sentry dashboard; review PII/retention/config.
- [x] Host the production Vite build at the [approved HTTPS frontend URL](https://fairbid.neuroweather.space:86/) with a trusted certificate and a restricted WebSocket proxy.
- [ ] Review public-demo operational protections (global limits, scheduled retention and host-authorized lab are implemented); add per-network/account protections and assess scheduled cleanup and service costs after authorized public deployment; complete accessibility and cross-browser/device acceptance.
- [x] Publish [the approved public GitHub repository](https://github.com/RealZel/FairBid) after reviewing the source, evidence, and common secret patterns; no private environment files, private keys, or test databases are included.
- [x] Record public deployment and actual browser checks in `hackathon.md` and `evidence/public-smoke.json`; add external Sentry delivery evidence when available.
- [ ] Record short demo video showing multi-client auction, stress lab, replay safety, and Sentry evidence; submit via official form only after approval.

## Public deployment smoke test

On December 29, 2026, an independent Chromium browser connected over valid HTTPS and the live Convex WebSocket, verified a synthetic session, submitted and replayed a bid, closed the auction and triggered a lost-acknowledgement settlement. The audit ledger showed one simulated order and charge. The 390 px mobile view had no horizontal overflow and no page errors occurred. The public edge rejected direct administrative HTTP routes and did not expose raw Convex ports. During DNS propagation, the browser used the verified public address with the actual hostname and normal TLS verification. This is a focused smoke test, not a production availability or security guarantee. See `evidence/public-smoke.json`.

## Limitations

This prototype does not prevent all bots, Sybil accounts, seller shill bidding, network-level latency advantage or manipulation of external assets. The arithmetic challenge is intentionally solvable by scripts and only demonstrates the verification boundary. Host-authorized labs and global limits bound synthetic work but anonymous creation remains susceptible to deliberate capacity exhaustion. Browser session storage is readable by scripts on the same origin; a production system needs audited authentication, CSP/hosting security, and secret lifecycle handling. True marketplace fairness needs verifiable identity, bot/risk-scoring protections, auction policy, dispute handling and security review. This prototype does not claim ownership of any real asset and does not execute payments or blockchain transactions.

## References

- [Build Break](https://buildbreak.sh/)
- [Convex React quickstart](https://docs.convex.dev/quickstart/react)
- [Convex mutations](https://docs.convex.dev/functions/mutation-functions)
- [Sentry React documentation](https://docs.sentry.io/platforms/javascript/guides/react/)

## Verified local results (2026-12-29)

Actual runs against the locally deployed official Convex backend (synthetic only):

| Bid actions | Total operations | Seconds | Unverified rejects | Burst limited | Bid replays | Settlement writes | Settlement replays | Orders |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 160 | 2.284 | 25 | 13 | 20 | 1 | 19 | 1 |
| 250 | 310 | 3.325 | 63 | 14 | 20 | 1 | 19 | 1 |
| 500 | 560 | 7.317 | 125 | 15 | 20 | 1 | 19 | 1 |
| 1,000 | 1,060 | 11.453 | 250 | 17 | 20 | 1 | 19 | 1 |

Each run matched the predetermined highest eligible amount. Concurrent batches were at most 25, so the 1,000-bid workload is **not** a claim of 1,000 simultaneous users. Accepted-bid counts vary with actual scheduling. The two-browser interaction and mobile no-overflow check passed; no browser page errors were recorded. Thirteen Convex contract tests passed. Seventeen production-browser checks passed, including one-use invitations, fragment erasure, session reload recovery and exact pending-bid retry. The loopback-only browser intercepted no external requests. The configured production build completed; the npm advisory audit reported zero known vulnerabilities at scan time. The Sentry SDK emitted a sanitized envelope to the local receiver, with IP inference disabled. No external delivery was tested.

Evidence: `evidence/local-stress.json`, `evidence/browser-summary.json`, `evidence/sentry-local-envelope.json`, `evidence/dependency-audit.json`, `evidence/audit-report.md`, and the four local browser screenshots. These outputs represent the post-publication local audit of baseline commit `37a58906012f4e34d9627228d79978edebfd9a59`; earlier creation results are recorded in `hackathon.md` and the public baseline commit.
