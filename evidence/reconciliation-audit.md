# Final integrity qualification

## Verification architecture

- The workload action computes the expected maximum eligible participant from
  its generated inputs, executes real Convex mutations, and observes results.
- A separate internal query directly reads the bounded **complete** lab dataset
  and verifies request-to-bid correspondence, participant eligibility, monotonic
  bid amounts, the full audit sequence, expected winning participant, and that
  the one stored simulated order belongs to that participant.
- The result is not a pre-computed score. The UI displays 10/10 PASS only when
  the new report version has ten true invariant flags, and offers a JSON
  download containing the aggregate counts and up to 100 recent audit events.
  It is an application audit summary, not a signed or cryptographic proof.
- A unit-test fixture with 103 events deliberately corrupts the earliest
  event (outside the newest 100), changes the order's recipient, modifies a
  recorded bid amount, and marks a bidder unverified. The reconciliation flags
  detect those discrepancies. The fixture is a test of failure detection, not
  the benchmark; the separate integration suite runs actual mutations.

## Observed isolated Convex workload results

| Bid actions | Logical operations | Elapsed seconds | Stored requests | Accepted bids | Full audit events | Orders | Additional retry |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 160 | 5.726 | 108 | 14 | 17 | 1 | 0 |
| 250 | 310 | 12.423 | 258 | 43 | 46 | 1 | 0 |
| 500 | 560 | 21.379 | 508 | 73 | 76 | 1 | 0 |
| 1,000 | 1,060 | 42.224 | 1,008 | 163 | 166 | 1 | 1 |

All four runs passed every one of the ten invariant checks. The largest run
rejected 250 unverified bid attempts, limited 12 burst requests, replayed 20
accepted bid requests, and produced one settlement with 19 settlement replays.
It recovered one additional safe database mutation retry. Concurrency is
bounded to batches of 25; these are synthetic requests, not simultaneous users.

The release verifier passed with all six local static files and a trusted manifest; it failed as expected after intentionally modifying the bundled JavaScript and passed again after restoration. This was an isolated HTTP loopback test, not public release verification.

See `local-stress.json`, `browser-summary.json`, and the actual screenshots.
The public deployment of cyberpunk revision `003d981` is documented in
`public-redesign-smoke.json`; this new reconciliation release still awaits
an authorized server operator to deploy the new code and verifies both frontend and backend. External Sentry delivery was verified independently on deployed revision
`21cfd02` (see `sentry-cloud-verification.json`); reverify on this new release.
Participant eligibility remains unconfirmed.
