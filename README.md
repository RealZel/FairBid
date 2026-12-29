# FairBid

**Fair by design.** A synthetic auction application for rare digital collectibles and physical items, with live multi-browser bidding, transparent server-ordered bid history, bounded abuse controls, and simulated idempotent settlement.

**Built for the [Build Break hackathon](https://buildbreak.sh/) using Convex and Sentry.**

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
- **Live auction**: create a private sandbox, solve the explicitly labeled demo challenge, place and replay a bid, invite another browser to join (via a capability link), observe the real-time price, close and settle as the sandbox owner.
- **Integrity lab**: run bounded synthetic workloads of 100, 250, 500 or 1,000 bid actions, then inspect actual outcome counters, verification rejects, extra burst throttling, duplicate bid replays, one winning order and settlement retries.
- **Audit ledger**: inspect up to 100 most recent server-ordered accepted bids and state changes.

The local lab submits batches of up to 25 concurrent calls, followed by 20 burst calls, 20 duplicate-bid replays and 20 concurrent settlement calls. The number of accepted bids may vary because concurrent arrival is intentionally not ordered; the expected final winning amount and unique settlement are deterministic for the supplied synthetic workload. The lab tests our own sandbox only.

## Sentry integration (optional)

Set `VITE_SENTRY_DSN` to an authorized Sentry browser DSN in `.env.local`; restart or rebuild the frontend. Never place a Sentry auth token in a browser environment variable. The **Simulate lost settlement acknowledgement** option after closing the sandbox creates one simulated order, deliberately throws a handled synthetic lost-ack error, captures the sanitized fault via the real Sentry SDK, then retries the same settlement. The retry must not create another order. No user identification, participant or owner token, invitation link, request payload, breadcrumb, or stack is sent by the configured event filter.

With no DSN, telemetry is disabled. Local evidence of SDK transport is not proof of delivery to a real Sentry project; after authorized deployment, verify the event in the actual Sentry dashboard.

## Transaction model and controls

- All amounts are safe integer cents and constrained to a finite range. A bid must meet the floor or exceed the current bid by at least $1.
- Convex mutations atomically update the highest bid, accepted bid record, deduplicated request record and audit sequence. The first accepted equal-value bid takes precedence; equal or lower subsequent bids are rejected under the minimum-increment rule.
- The server issues separate random bearer capabilities for the sandbox owner and each participant; invite capability permits a guest to join, but not to close, settle or view owner credentials. Each sandbox has at most 40 guest/owner participants. These are demo capability sessions, not real identity authentication.
- Demo verification allows at most 3 incorrect challenge attempts. There is a per-participant budget of 8 fresh bid requests per 60 seconds; exact replay keys reuse original accepted/rejected outcomes even after rate limiting. A reused key with a different amount is rejected.
- Sandbox creation and synthetic lab execution have transactional global hourly caps (120 sandbox creations and 12 lab runs). These protect the prototype resource envelope; deliberate hostile use can still exhaust shared capacity. A public production design needs real identity/risk controls and per-network/session protection.
- Closing is restricted to the sandbox owner; bid acceptance stops when the auction closes or reaches the server-set expiry. Settlement is allowed after closing/expiry and requires a winner.
- Settlement uses one indexed order per auction and a stable payment key; order and simulated charge are represented by a single atomic ledger write. There are no external payment calls. A real gateway integration requires gateway idempotency, webhook verification, reconciliation and PCI/legal review.
- The audit is application append-only (no edit endpoint), but not a cryptographically immutable blockchain. Database operators are trusted.

## Tests

```bash
npm run build
npm test
```

The test harness executes original Convex functions with official Convex testing utilities. For the full integration and synthetic stress test against a separately running local Convex backend plus the browser:
```bash
# With the local Convex backend running, use this DSN ONLY for the test receiver.
VITE_SENTRY_DSN=http://public@127.0.0.1:7777/1 npm run dev -- --host 127.0.0.1
# In another terminal:
VITE_CONVEX_URL=http://127.0.0.1:3210 node tests/live.mjs
```
The browser test uses npm-distributed Chromium and a local-only HTTP envelope receiver. A fallback local-only test script for an existing official Convex backend binary is in `scripts/local-e2e.sh`. Evidence files are actual generated test outputs in `evidence/`.

## Deployment checklist (not yet done)

- [ ] Obtain owner approval and verify Build Break eligibility, rules and submission deadline.
- [ ] Prepare an authorized Convex cloud project, deploy this repo using its actual production settings and verify the query/mutation/action integration.
- [ ] Create/configure authorized Sentry project and DSN; verify actual handled fault in Sentry dashboard; review PII/retention/config.
- [ ] Host the production Vite build at an approved HTTPS frontend URL using the authorized Convex deployment URL.
- [ ] Add independent public-demo operational protections, enforce retention/cleanup, avoid exposing internal lab controls to costly abuse, validate accessibility, cross-browser/mobile behavior and failure handling.
- [x] Publish [the approved public GitHub repository](https://github.com/RealZel/FairBid) after reviewing the source, evidence, and common secret patterns; no private environment files, private keys, or test databases are included.
- [ ] Update `hackathon.md` from actual deployment and partner evidence, not estimates.
- [ ] Record short demo video showing multi-client auction, stress lab, replay safety, and Sentry evidence; submit via official form only after approval.

## Limitations

This prototype does not prevent all bots, Sybil accounts, seller shill bidding, network-level latency advantage or manipulation of external assets. The arithmetic challenge is intentionally solvable by scripts and only demonstrates the verification boundary. True marketplace fairness needs verifiable identity, bot/risk-scoring protections, auction policy, dispute handling and security review. This prototype does not claim ownership of any real asset and does not execute payments or blockchain transactions.

## References

- [Build Break](https://buildbreak.sh/)
- [Convex React quickstart](https://docs.convex.dev/quickstart/react)
- [Convex mutations](https://docs.convex.dev/functions/mutation-functions)
- [Sentry React documentation](https://docs.sentry.io/platforms/javascript/guides/react/)

## Verified local results (2026-12-29)

Actual runs against the locally deployed official Convex backend (synthetic only):

| Bid actions | Total operations | Seconds | Unverified rejects | Burst limited | Bid replays | Settlement writes | Settlement replays | Orders |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 160 | 1.663 | 25 | 13 | 20 | 1 | 19 | 1 |
| 250 | 310 | 3.134 | 63 | 14 | 20 | 1 | 19 | 1 |
| 500 | 560 | 6.333 | 125 | 15 | 20 | 1 | 19 | 1 |
| 1,000 | 1,060 | 10.031 | 250 | 17 | 20 | 1 | 19 | 1 |

Each run matched the predetermined highest eligible amount. Concurrent batches were at most 25, so the 1,000-bid workload is **not** a claim of 1,000 simultaneous users. Accepted-bid counts vary with actual scheduling. The two-browser interaction and mobile no-overflow check passed; no browser page errors were recorded. Seven Convex contract tests passed. The Sentry SDK emitted a sanitized envelope to the local receiver, with IP inference disabled. No external delivery was tested.

Evidence: `evidence/local-stress.json`, `evidence/browser-summary.json`, `evidence/sentry-local-envelope.json`, and the four local browser screenshots.
