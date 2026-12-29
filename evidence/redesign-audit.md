# FairBid redesign & reliability audit

Baseline: `dccc58ead8828a9912609777580ed0cf37fd258b`, the previously deployed public demo documentation. The changes here are a contest prototype, not a financial service.

| Finding | Repair |
|---|---|
| The former dashboard made the demo feel like an internal admin tool. The artwork and bid controls competed with technical copy. | Original generated pixel-art cyberpunk waterfront collectible, simplified three-tab navigation, curated price/verification/bid panel, compact recent bids, independent integrity lab and ledger. |
| A starting floor was labeled the highest bid, and the next-amount input could remain stale when another participant bid. | Distinct starting-price label, automatic live minimum until manual edit, explicit minimum shortcut, and exact pending amount/key preservation. |
| At the upper bound, a next amount beyond the supported range could be suggested. | Display the maximum-price state and disable new bids while preserving safe pending-request replay. Added exact-cent ceiling contract regression. |
| The auction controls and settlement were not clearly separated from normal bidding. | Hide testing controls behind an explicit disclosure, expose settled state and winner, reject unconfirmed settlement recovery if the order ID differs. |
| Slow hosts can exhaust Convex's internal optimistic-concurrency retry budget during a hot-participant burst. This was reproduced on a local Chromium lab run. The old expected throttling count also assumed the entire workload finished inside the same 60-second window. | A dedicated unused lab host tests its own fresh rate budget in waves of five; eight low bids and precisely twelve throttled requests are required. Bounded same-argument retries with backoff and jitter apply only to idempotent bid/settlement mutations. Initial sandbox creation and enrollment are never retried automatically. Logical workload counts remain unchanged; extra recovery retries are counted separately. |
| Mobile bidding controls were below the artwork and could be difficult to reach quickly. | Small-screen price shortcut focuses the bidding panel; 320 and 390 px overflow checks, keyboard verification, responsive ledger and reduced-motion support. |
| If a stored session becomes malformed, the error boundary offered no recovery path beyond reloading. | Check the stored session shape and provide an explicit fresh-start recovery action. |

## Remaining limitations

- This app demonstrates integrity of *accepted* bids and idempotent synthetic order writes. It is not a bot-proof platform, does not verify identities, does not guarantee network equalization, and handles no real money, assets, or blockchain transactions.
- Public deployment was not changed during the redesign. The prior HTTPS endpoint answered HTTP 200 on the read-only check in `public-head-check.json`. Deploy the updated lab action as well as the frontend before claiming the redesigned public demo is live.
- Sentry's local SDK transport and sanitization are tested; a real authorized Sentry project, exact ingestion-origin CSP allowance and dashboard verification are still required for public event delivery.
- Bounded lab quotas still permit deliberate shared-capacity exhaustion by anonymous clients. A production deployment needs independently reviewed access controls, resource protections and monitoring. Tests assess Chromium desktop/mobile; they do not prove every browser, device or accessibility use case.

## Observed results for the previous redesign (historical)

- All 15 contract tests passed; the TypeScript/Vite build succeeded. Nonfatal dependency bundling warnings do not prevent output.
- All four full synthetic stress workloads passed all eight explicit invariant checks. At 1,000 bids: 1,060 logical operations, 38.880 seconds, 12 burst requests limited, 250 unverified rejects, 20 exact bid replays, one simulated order/charge and 19 settlement retries. The 500-bid run recovered two extra safe retries.
- All 23 browser acceptance checks passed in Chromium, including mobile widths 320 and 390, real-time guest bidding, actual local Sentry SDK HTTP envelope and pending bid recovery. No recorded page errors or outside browser requests.
- Fresh npm audit on the unchanged lockfile reported zero known advisories.
