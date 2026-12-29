# FairBid

**Every bid counts. Every settlement happens once.**

FairBid makes auction integrity visible. It is an interactive, real-time sandbox for time-sensitive digital collectibles and scarce items, built with **Convex** and **Sentry** for [Build Break](https://buildbreak.sh/).

[**Open the public FairBid demo**](https://fairbid.neuroweather.space:86/) · [Build log](hackathon.md) · [Judge walkthrough](SUBMISSION.md)

> The redesigned frontend and updated lab action (`003d981`) are now deployed and have passed a live public smoke test. The app is a simulation: no money or assets move. Sentry cloud delivery is configured and independently verified on the live app.

![FairBid live bidding interface — The Aurora Edition](evidence/desktop-live-bidding.png)

*Actual local screenshot from two-browser testing; Sentry was configured only to the loopback test receiver.*

## Why FairBid?

A scarce-item release is not just a beautiful storefront. It is a concurrency, trust, and recovery problem. A bidder needs to know that retries cannot create an extra bid or charge and that a recorded winner is actually supported by the accepted bid history.

| Common failure mode in a naive auction | FairBid's demonstrated response |
|---|---|
| Simultaneous bids read an outdated price | Convex atomic mutations enforce the minimum increment and update the winner and audit together. |
| Double-clicks or an uncertain network response | Exact request IDs preserve original outcomes; a pending bid can be recovered after reload. |
| Burst requests from automated actors | A bounded verification demo and fresh-request rate limits; exact replays remain safe. |
| Lost settlement acknowledgement | One simulated order; a retried settlement returns the original order ID. Sentry captures the sanitized handled fault when configured. |
| A winner displayed without a trace | Server-ordered audit events and real-time bid updates expose the result. |

**The differentiator is demonstrability:** the Integrity Lab runs actual bounded concurrent requests against Convex and verifies eight explicit invariants, not a pre-computed dashboard. The system does not claim that existing marketplaces universally lack these controls or that this demo solves identity, bots, shill bidding, network latency or real payments.

## Judge's quick path

1. Open a sandbox, complete demo verification, and place a bid. The displayed price updates from the database, and the next bid follows the live minimum until manually edited.
2. Invite another participant in a separate private browser window. Bid there and watch the host's recent bids and price change in real time.
3. Open **Demo controls**, replay the last request, then close, choose the simulated lost acknowledgement, and settle. Inspect the ledger for the single simulated order.
4. Open **Integrity lab**, select 1,000 synthetic bids, and let the actual backend run. Review the pass/fail invariants and counts, including the 19 settlement retries.

[Original gallery art](public/art/aurora-city.png) · [Mobile screenshot](evidence/mobile-auction.png)

## Run locally

Requires Node.js 22+ and npm. No paid services, wallet, cryptocurrency or real payment is required.

```bash
npm ci
CONVEX_AGENT_MODE=anonymous npx convex dev
# In another terminal, with the VITE_CONVEX_URL written by Convex:
npm run dev
```

Open the URL Vite prints. The dashboard has three sections:
- **Live auction**: create a private sandbox, solve the explicitly labeled demo challenge, place a bid, replay it from Demo controls, invite another browser using a five-minute, single-use capability link, observe the real-time price, close and settle as the sandbox owner.
- **Integrity lab**: run bounded synthetic workloads of 100, 250, 500 or 1,000 bid actions, then inspect actual outcome counters, verification rejects, extra burst throttling, duplicate bid replays, one winning order and settlement retries.
- **Audit ledger**: inspect up to 100 most recent server-ordered accepted bids and state changes.

The local lab submits batches of up to 25 concurrent calls, followed by 20 burst calls in waves of five from a dedicated rate-limit actor, 20 duplicate-bid replays and 20 concurrent settlement calls. Bounded retries reuse identical arguments for idempotent bid and settlement calls if the database retry budget is exhausted. Logical operation counts exclude these extra retries, which are reported separately. The number of accepted bids may vary because concurrent arrival is intentionally not ordered; the expected final winning amount and unique settlement are deterministic for the supplied synthetic workload. The lab tests our own sandbox only.

## Sentry integration

Set `VITE_SENTRY_DSN` to an authorized Sentry browser DSN in `.env.local`; restart or rebuild the frontend. Never place a Sentry auth token in a browser environment variable. The **Simulate lost settlement acknowledgement** option in Demo controls after closing the sandbox creates one simulated order, deliberately throws a handled synthetic lost-ack error, captures the sanitized fault via the real Sentry SDK, then retries the same settlement. The retry must not create another order. No user identification, participant or owner token, invitation link, request payload, breadcrumb, or stack is sent by the configured event filter.

With no DSN, telemetry is disabled. The live deployment uses an authorized React project and permits only its exact Sentry ingestion origin in the production CSP. On December 29, 2026, the public browser triggered the handled lost acknowledgement, received HTTP 200 from Sentry, and the authenticated Sentry CLI confirmed the exact matching event and issue **FAIRBID-1** (one occurrence). The application ledger confirmed exactly one simulated order. The event includes nonidentifying production environment and source release metadata; it contains no user, request, breadcrumbs, context, stack trace or private session values, with SDK IP inference disabled. Tracing, logs, replay, and source-map upload are intentionally not enabled. See `evidence/sentry-cloud-verification.json`. Do not remove CSP or allow arbitrary origins.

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
The browser test uses npm-distributed Chromium and a local-only HTTP envelope receiver. A fallback local-only test script for an existing official Convex backend binary is in `scripts/local-e2e.sh`. It sets CI mode to disable the Convex CLI's vendor telemetry, explicitly blanks the backend Sentry DSN, disables its beacon and requires a loopback-only browser test including HTTP/WebSocket routing. Use `CONVEX_BINARY` and optional `FAIRBID_CONVEX_PORT`, `FAIRBID_SITE_PORT`, `FAIRBID_FRONTEND_PORT`, `FAIRBID_SENTRY_PORT` to select an isolated local instance. This audit changed demo schema and capability hashing; use a fresh development database (do not delete or migrate an existing database without review). Use `FAIRBID_BROWSER_ONLY=1` to rerun only the browser phase without replacing prior stress evidence; the default runs all four workloads. Evidence files are actual generated test outputs in `evidence/`.

## Deployment checklist

- [ ] Obtain owner approval and verify Build Break eligibility, rules and submission deadline.
- [x] Deploy the actual functions to an authorized self-hosted Convex instance; verify public WebSocket queries, actions and mutations. Contest acceptance of self-hosted Convex remains to be confirmed.
- [x] Configure the authorized React Sentry project and verify the actual handled public fault through an authenticated issue and event lookup; keep privacy-restricted error reporting. Review retention before any production use beyond the demo.
- [x] Host the redesigned production Vite build at the [approved HTTPS frontend URL](https://fairbid.neuroweather.space:86/) with a trusted certificate and a restricted WebSocket proxy.
- [ ] Review public-demo operational protections (global limits, scheduled retention and host-authorized lab are implemented); add per-network/account protections and assess scheduled cleanup and service costs after authorized public deployment; complete accessibility and cross-browser/device acceptance.
- [x] Publish [the approved public GitHub repository](https://github.com/RealZel/FairBid) after reviewing the source, evidence, and common secret patterns; no private environment files, private keys, or test databases are included.
- [x] Record public deployment and actual browser checks in `hackathon.md` and `evidence/public-smoke.json`; external Sentry delivery evidence is in `evidence/sentry-cloud-verification.json`.
- [ ] Deploy the redesigned frontend and updated lab action to the authorized public instance, then re-run public smoke checks. No schema migration is required.
- [ ] Record short demo video showing multi-client auction, stress lab, replay safety, and Sentry evidence; submit via official form only after approval.

## Public deployment smoke test

The redesigned production build and updated backend action were deployed at source revision `003d9810853a1ba706a698307593ae4b85c326b1`. Independent public Chromium checks confirmed both pixel-art assets, 320/390 px layouts, verification and reload, bid validation and replay, single-use invitation, independent guest bidding and realtime price update, guest authorization restriction, and exactly one simulated order after a lost acknowledgement. The public 100-bid lab processed 160 synthetic logical operations in 8.81 seconds and passed all eight invariants, with zero browser page errors or external browser requests. TLS was verified normally. The larger local stress workloads remain separate evidence; no public 1,000-bid load is claimed. Separate cloud Sentry verification is recorded above.


For the prior source commit `a30f213`, on December 29, 2026, an independent Chromium browser connected over valid HTTPS and the live Convex WebSocket, verified a synthetic session, submitted and replayed a bid, closed the auction and triggered a lost-acknowledgement settlement. The audit ledger showed one simulated order and charge. The 390 px mobile view had no horizontal overflow and no page errors occurred. The public edge rejected direct administrative HTTP routes and did not expose raw Convex ports. During DNS propagation, the browser used the verified public address with the actual hostname and normal TLS verification. This is a focused smoke test, not a production availability or security guarantee. See `evidence/public-smoke.json`.

## Limitations

This prototype does not prevent all bots, Sybil accounts, seller shill bidding, network-level latency advantage or manipulation of external assets. The arithmetic challenge is intentionally solvable by scripts and only demonstrates the verification boundary. Host-authorized labs and global limits bound synthetic work but anonymous creation remains susceptible to deliberate capacity exhaustion. Browser session storage is readable by scripts on the same origin; a production system needs audited authentication, CSP/hosting security, and secret lifecycle handling. True marketplace fairness needs verifiable identity, bot/risk-scoring protections, auction policy, dispute handling and security review. This prototype does not claim ownership of any real asset and does not execute payments or blockchain transactions.

## References

- [Build Break](https://buildbreak.sh/)
- [Convex React quickstart](https://docs.convex.dev/quickstart/react)
- [Convex mutations](https://docs.convex.dev/functions/mutation-functions)
- [Sentry React documentation](https://docs.sentry.io/platforms/javascript/guides/react/)

## Verified local results (2026-12-29 UTC, redesigned version)

Actual runs against a fresh official self-hosted Convex backend (synthetic only):

| Bid actions | Logical operations | Seconds | Unverified rejects | Burst limited | Bid replays | Settlement writes | Settlement replays | Orders | Extra safe retries |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 160 | 7.307 | 25 | 12 | 20 | 1 | 19 | 1 | 0 |
| 250 | 310 | 11.645 | 63 | 12 | 20 | 1 | 19 | 1 | 0 |
| 500 | 560 | 27.501 | 125 | 12 | 20 | 1 | 19 | 1 | 2 |
| 1,000 | 1,060 | 38.880 | 250 | 12 | 20 | 1 | 19 | 1 | 0 |

Every run passed all eight invariants, including the predetermined highest eligible amount and a single correct simulated order. The 500-bid run recovered from two additional mutation retries; their original arguments were preserved. Concurrent workload batches were at most 25, so the 1,000-bid workload is **not** a claim of 1,000 simultaneous users. Accepted-bid counts and elapsed time vary with scheduling and hardware.

- **15/15** Convex contract tests passed.
- **23/23** browser acceptance checks passed, including live minimum following, exact pending-bid retry, two-browser realtime bidding, one-use invitation, settlement and mobile layout at 320 and 390 px. No recorded page errors or external browser requests.
- Configured TypeScript/Vite production build succeeded. The unchanged lockfile passed the fresh npm audit with zero known advisories. Vite emitted nonfatal `use client` bundling warnings from lucide-react.
- The Sentry SDK emitted a sanitized envelope to the loopback receiver with IP inference disabled. No external dashboard delivery was tested.

Evidence: `evidence/local-stress.json`, `evidence/browser-summary.json`, `evidence/sentry-local-envelope.json`, `evidence/dependency-audit.json`, `evidence/redesign-audit.md`, and six actual local browser screenshots. `evidence/public-smoke.json` and `evidence/audit-report.md` retain the historical prior-version findings. The redesigned source is locally validated and also passed the public verification described in `evidence/public-redesign-smoke.json`.
