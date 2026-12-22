# Evidence

What has been observed, where, and what has not. Updated 22 December 2026.

## Read this first

The deployed site is **not yet connected to Inngest Cloud**: its two Inngest keys
are not set in Vercel. No case has run in Inngest Cloud through the deployed
application. Nothing below should be read as if it had.

| Environment | Meaning | Status |
|---|---|---|
| Local stack | Real Inngest dev server, real SQLite ledger through Miniflare, the real site | Verified |
| CI | The same stack on a clean GitHub runner | See the [Actions tab](https://github.com/ometere123/permit/actions) |
| Cloud spike | A throwaway worker connected to Inngest Cloud Production, not the deployed app | Observed once |
| Production | Deployed site, deployed ledger, Inngest Cloud | **Not yet observed** beyond pages and ledger |

## Local stack run

[evidence/local/scenarios.json](evidence/local/scenarios.json): 15 of 15
scenarios and 52 of 52 checks passed, 22 December 2026 03:13 UTC. Run IDs in that
file are dev-server IDs and do not exist in Inngest Cloud.

| Primitive | Scenario | Observed |
|---|---|---|
| Durable steps | retry | The press failed once and succeeded on a later attempt; earlier steps ran once; two stamps, no duplicate |
| Fail fast | invalid, already-off | One failed validation, no retry, no later step, lamp unchanged |
| Invoke | success | A separate `photonic-audit` run filed for the case |
| Wait for event | wrong-approval, expiry | Wrong code refused; another desk refused; unanswered window expired |
| Sleep and cancel | cancel | Inngest reported the run cancelled; the lever step never ran |
| Concurrency keys | compete | Lever pulls did not overlap; one completed, one superseded |
| Throttling | priority | Gaps between audit starts: 3001, 3008, 2994, 2996, 3004 ms |
| Debounce | debounce | 6 edits, 1 preview run, holding revision 6 |
| Fan-out | success, lost-department, absent-department | 4 departments; a lost file recalled once; a silent department blocks the switch |
| Priority | priority | Urgent file sent 6th started 2nd |
| Batching | batch | 12 events in 3 runs of 5, 5 and 2 |
| Agent evals | success, bench | Variant selected and scored; both writers ran all 6 declared cases |

## Measurements

[evidence/local/measurements.json](evidence/local/measurements.json)

| | Ordinary switch | PERMIT, one successful case |
|---|---|---|
| Writes needed to turn the lamp off | 1 | 1, after everything else |
| Workflow runs | 0 | 8 filed, plus the Records Office |
| Step spans | 0 | 35 |
| Time | about 0.001 ms (mean of 1,000 local writes) | about 41 s, including scripted countersignature |

The ordinary switch is faster. That is the joke.

## Cloud spike

Before building, one integration check ran against Inngest Cloud Production at
02:15 UTC on 22 December, from a development container over `connect`:

* [evidence/spike/run-trace.json](evidence/spike/run-trace.json): a
  `group.experiment` step selecting a variant, traced by Inngest Cloud.
* [evidence/spike/experiment.json](evidence/spike/experiment.json): the experiment
  `notice-style-bench` with 2 runs per variant and scores `notice-accuracy`,
  `variant-accuracy` and `variant-fits-ledger`, as returned by Inngest's API.

This shows the evaluation features work on this account. It is not evidence that
the deployed product uses them.

## Production checks so far

| Check | Result |
|---|---|
| `/`, `/guide`, `/exhibits` | 200 |
| Create a guest session on the public site | 201, stored in Cloudflare D1 |
| Receipt public key served | matches `shared/receipt-key.json` |
| Ledger without a token, and with the local development token | 401 |
| `/api/inngest` | 500: signing key not configured |

These were observed on the first deployment (commit `8d5e5f3`). Later commits are
not deployed yet.

## Not yet produced

* Any Cloud run, trace or score from the deployed application.
* Public exhibits.
* The per-case evidence bundle from Cloud.
* The demonstration video and screenshots of Cloud.
