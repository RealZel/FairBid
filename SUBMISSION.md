# FairBid — Build Break entry kit

## Submission copy (English)

**Name:** FairBid

**Tagline:** Every bid counts. Every settlement happens once.

**Description:** A beautiful auction is easy to showcase; proving that the winning bid and settlement remain consistent under concurrent requests, replays and network failures is harder. FairBid turns that engineering challenge into an interactive, real-time pixel-art auction. Convex transactions accept eligible bids and update a server-ordered ledger atomically. Exact request keys make retries safe, and settlement produces a single simulated order even after a lost acknowledgement. Sentry is integrated for sanitized handled-error reporting. The Integrity Lab runs real synthetic workloads of up to 1,000 bids, then checks eight invariants and exposes the results. This is a safe, synthetic prototype, not a payment processor or bot-proof marketplace.

**Public repository:** https://github.com/RealZel/FairBid

**Live demo:** https://fairbid.neuroweather.space:86/ (redesigned frontend and updated lab action deployed and publicly smoke-tested)

**Partners:** Convex, Sentry (live SDK event and exact issue confirmed)

**Gallery image:** `public/art/aurora-city.png` or `evidence/desktop-live-bidding.png` from the deployed redesign.

## Demo video storyboard (2 minutes 30 seconds; optional)

- **0:00–0:15 — Hook.** Show the cyberpunk waterfront collectible. "When thousands of people want the same item, can you trust the winning bid?"
- **0:15–0:40 — Real-time proof.** Verify a sandbox participant. Place a bid, invite a separate browser, place a higher bid there, and show the host's live price changing.
- **0:40–1:05 — Retry safety.** Expand Demo controls, replay the last request, close the auction and enable the lost-ack fault. Settle, then show that the ledger records exactly one simulated order and charge. Show the matching sanitized Sentry issue FAIRBID-1 and the one-order audit. The authorized account owner can present the dashboard; the public evidence file contains the verified event fields without private dashboard access.
- **1:05–2:10 — Integrity under pressure.** Run the 1,000-bid lab and show the eight measured checks. Describe the bounded batches of up to 25 concurrent calls accurately; this is not 1,000 simultaneous users.
- **2:10–2:30 — Result.** Show the audit ledger and explain the next steps: real identity, risk controls, payment integration and reconciliation. "Fair by design — and checkable by anyone."

## Requirements checklist

Based on the official [Build Break rules and FAQ](https://buildbreak.sh/) checked on 2026-12-29 and the public [Build Break skill](https://github.com/waynesutton/buildbreak/tree/main/skills/buildbreak).

| Requirement | Status / evidence |
|---|---|
| New app started on/after Dec 14, 2026 | Ready: first meaningful repository commit dated Dec 29, 2026. |
| Public GitHub repo | Public repository includes the deployed redesign. |
| Live URL | Redesigned revision `003d981` deployed over verified HTTPS; public two-browser smoke test and 100-bid lab passed. |
| Uses Convex + at least one partner | Source evidence: `convex/`, `src/main.tsx`, `package.json`; live public Sentry event matched its authenticated issue and event lookup (see `evidence/sentry-cloud-verification.json`). Contest acceptance of self-hosted Convex remains to be confirmed. |
| Accurate build log | `hackathon.md` and test evidence in `evidence/`. |
| Entrant eligibility | Confirm with entrant: 18+, disallowed locations and conflict-of-interest exclusions, solo or team of two max, one entry per person/team per week. Do not bypass eligibility. |
| Submission form | Sign in as eligible entrant, upload live URL and public repo; gallery image and demo video link optional. |

Week 3 closes Sunday Jan 3, 2027 at 11:59 PM PT (Monday Jan 4, 10:59 AM Moscow time). Final deadline Jan 15, 2027 at 5 PM PT. Verify the current official submission page before filing. No submission is claimed by this document.

## Pre-submission acceptance

- Recheck the public URL and matching GitHub source revision on desktop, mobile, and a separate guest browser.
- Test invitation, verification, live bids, replay, settlement, ledger, lab, and reload; capture the actual resulting evidence.
- Completed: configured the authorized Sentry project using only the public browser DSN; permitted its exact ingestion origin in the production CSP and verified receipt of the actual sanitized `lost_ack` event.
- Confirm entrant eligibility and contest acceptance of self-hosted Convex with the organizer if necessary. Submit only as the eligible entrant, without inventing account details or misrepresenting test results.
