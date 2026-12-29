# FairBid independent published-source audit

Baseline: public repository https://github.com/RealZel/FairBid, commit `37a58906012f4e34d9627228d79978edebfd9a59`. Findings concern a synthetic contest demo, not a financial service. No live public deployment, real wallet, or real payment is involved.

| Severity | Observed baseline defect | Local repair |
|---|---|---|
| High (demo access) | Reusable static invite could be shared and redeemed repeatedly, filling participant capacity. | One-use, five-minute invite issued by the host; atomic redemption, cap of 39 issued invitations, immediate URL fragment erasure, no-referrer policy. |
| High (credential exposure) | Raw owner/invite/participant bearer strings were stored in auction-related tables. | Store SHA-256 digests of server-generated high-entropy capabilities in application tables; raw digest is rejected as a bearer token. Test cross-auction access and role boundaries. |
| Medium (lifecycle/invariants) | After the deadline the server rejected bids, but state could remain open; settlement after expiry did not necessarily log a close. | Schedule expiry; settlement atomically closes expired auctions before settlement; preserve ordered audit sequence. No-bid expiry creates no order. |
| Medium (resource controls) | Lab only had a global cap, no owner capability; expired auctions and dependent records accumulated. | Require host capability and max four lab runs per sandbox; reserve host and global quotas atomically; 24-hour scheduled batched cleanup. Global caps still do not guarantee resistance to anonymous resource-exhaustion attacks. |
| Medium (client reliability) | Reload created a fresh auction; ambiguous bid response left no explicit pending attempt. Amount input rounded extra decimal digits. | Preserve session in tab storage; retain exact unconfirmed bid key/amount before network call and retry same attempt after reload. Strict integer-cent input conversion, explicit original replay status and transient rate-limit retry time. |
| Medium (build readiness) | Build without deployment environment compiled a nonfunctional fallback page; lab PASS did not explicitly account for every outcome or actual order amount. | Reject missing/unsafe deployment configuration for builds; test configured production output. Lab assertions check all counts, exact settlement ID and amount, audit sequence and expected winner. |
| Low (UI/a11y) | Guest viewed host labeled “You”; old lab PASS remained visible while another test ran; invitation failure messages generic. | Host label; clear previous lab result when changing test; explicit expired/used invitation message; semantic nav state, selected-size ARIA, table headers/caption and form labels. |
| Low (data/privacy) | The local test script did not explicitly disable vendor CLI telemetry. | CI mode, blank backend DSN, disabled backend beacon; local Sentry test sink with network isolation and no external dashboard claim. |

Dependency scan queried the npm advisory database using the exact published lockfile: zero reported vulnerabilities at scan time. No dependencies or source license were changed.

Remaining risks before a public production marketplace: genuine identity verification/risk scoring, Sybil and shill bidding prevention, per-network/account rate limits, full operational monitoring and secure hosting/CSP, retention testing over a real 24-hour interval, real payment provider/idempotency/reconciliation, privacy/security/legal review, independent real-device/cross-browser accessibility evaluation. The demo has no payment/NFT execution capability.

## Actual post-repair local qualification

- Official local Convex backend schema and functions deployed in isolated localhost instance. No cloud deployment.
- 13/13 original-function contract tests passed; the configured production TypeScript/Vite build succeeded.
- 17/17 production browser checks passed; no browser page errors and no external browser requests.
- All four live synthetic stress runs passed every 8 explicit integrity checks. Total 1,060 operations in 11.453s for the 1,000-bid workload; one simulated order, one settlement write, 19 identical settlement replays, 20 exact bid replays, 17 burst limits, 250 unverified bid rejects. Max concurrent batch size 25.
- The browser test used exactly a local Sentry SDK sink, captured sanitized envelope without user/request/context/breadcrumb details or invitation secret, and verified IP inference is disabled. Real dashboard delivery remains unverified.
