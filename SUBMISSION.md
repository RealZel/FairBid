# FairBid — Build Break entry kit

## Submission copy (English)

**Name:** FairBid

**Tagline:** Every bid counts. Every settlement happens once.

**Description:** A beautiful auction is easy to showcase; proving that the winning bid and settlement remain consistent under concurrent requests, replays and network failures is harder. FairBid turns that engineering challenge into an interactive, real-time pixel-art auction. Convex transactions accept eligible bids and update a server-ordered ledger atomically. Exact request keys make retries safe, and settlement produces a single simulated order even after a lost acknowledgement. Sentry is integrated for sanitized handled-error reporting. The Integrity Lab runs real synthetic workloads of up to 1,000 bids, then independently reconciles the complete stored synthetic ledger against ten invariants and exports the results as JSON. This is a safe, synthetic prototype, not a payment processor or bot-proof marketplace.

**Public repository:** https://github.com/RealZel/FairBid

**Live demo:** https://fairbid.neuroweather.space:86/ (cyberpunk revision 003d981 deployed and publicly smoke-tested; deploy the new observatory and reconciliation functions before final submission)

**Partners:** Convex, Sentry (real cloud event verified on prior deployed revision)

**Gallery image:** `public/art/aurora-city.png` or `evidence/desktop-live-bidding.png` from the current design.

## Demo video storyboard (2 minutes 30 seconds; optional)

- **0:00–0:15 — Hook.** Show the cyberpunk waterfront collectible. "When thousands of people want the same item, can you trust the winning bid?"
- **0:15–0:40 — Real-time proof.** Verify a sandbox participant. Place a bid, invite a separate browser, place a higher bid there, and show the host's live price changing.
- **0:40–1:05 — Retry safety.** Expand Demo controls, replay the last request, close the auction and enable the lost-ack fault. Settle, then show that the ledger records exactly one simulated order and charge. Show the matching sanitized issue FAIRBID-1 using the verified public evidence; the authorized account owner can present the dashboard.
- **1:05–2:10 — Integrity under pressure.** Run the quick 100-bid lab and show the ten measured checks. Briefly show the recorded 1,000-bid run from the isolated qualification, accurately labeled with its actual elapsed time and environment. Batches of up to 25 concurrent calls, not 1,000 simultaneous users.
- **2:10–2:30 — Result.** Download the actual integrity report, show the audit ledger and explain the next steps: real identity, risk controls, payment integration and reconciliation. "Fair by design — and checkable by anyone."

## Requirements checklist

Based on the official [Build Break rules and FAQ](https://buildbreak.sh/) rechecked on 2026-12-30 Moscow time and the public [Build Break skill](https://github.com/waynesutton/buildbreak/tree/main/skills/buildbreak).

| Requirement | Status / evidence |
|---|---|
| New app started on/after Dec 14, 2026 | Ready: first meaningful repository commit dated Dec 29, 2026. |
| Public GitHub repo | Public repository includes the redesigned frontend and independent reconciliation implementation; see Git history for exact releases. |
| Live URL | Reconciliation revision `e57de8b` deployed over verified HTTPS; six file hashes, public two-browser smoke test, ten-check 100-bid lab, downloadable report and live Sentry event verified. |
| Uses Convex + at least one partner | Source evidence: `convex/`, `src/main.tsx`, `package.json`; Real public Sentry event matched its authenticated issue and event lookup (see `evidence/sentry-cloud-verification.json`). Contest acceptance of self-hosted Convex remains to be confirmed. |
| Accurate build log | `hackathon.md` and test evidence in `evidence/`. |
| Entrant eligibility | Confirm with entrant: 18+, disallowed locations (the FAQ explicitly includes Russia and Quebec) and conflict-of-interest exclusions, solo or team of two max, one entry per person/team per week. Do not bypass eligibility. |
| Submission form | Sign in as eligible entrant, upload live URL and public repo; gallery image and demo video of at most three minutes optional. |

Week 3 closes Sunday Jan 3, 2027 at 11:59 PM PT (Monday Jan 4, 10:59 AM Moscow time). Final deadline Jan 15, 2027 at 5 PM PT. Verify the current official submission page before filing. No submission is claimed by this document. The official FAQ says judges and agents check the actual project and repo for partner-stack usage; no guaranteed award or unpublished judging weights are assumed.

## Pre-submission acceptance

- Use DEPLOYMENT.md and the release manifest verifier to check the exact public build; test desktop, mobile, and a separate guest browser.
- Test invitation, verification, live bids, replay, settlement, ledger, lab, and reload; capture the actual resulting evidence.
- Preserve the authorized Sentry DSN and exact ingestion-origin CSP; verified on prior deployment. Reverify receipt of a sanitized `lost_ack` event from the new release.
- Confirm entrant eligibility and contest acceptance of self-hosted Convex with the organizer if necessary. Submit only as the eligible entrant, without inventing account details or misrepresenting test results.
