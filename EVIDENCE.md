# Evidence

What has been observed, where, and what has not. Updated 22 December 2026.

## Where it was observed

PERMIT runs in Inngest Cloud. The deployed site, the deployed ledger and Inngest
Cloud Production ran every scenario below together.

| Piece | Revision observed |
|---|---|
| Site and `/api/inngest` (Vercel) | `efab56a` |
| Ledger Worker and D1 (Cloudflare) | `151f14f` |

Later commits change the site (closure messages, saved copy of exhibits, the
recording served from the site, a longer pause for the slow lever). They are
**not deployed yet**, so nothing here shows them in production.
`GET /api/status` reports the revision currently served.

## Production runs

| What | Result | File |
|---|---|---|
| Scenario suite, 22 Dec 05:19 UTC | 16 of 16 scenarios, 60 of 60 checks | [scenarios.json](evidence/cloud/scenarios.json) |
| Browser tests against the public site | 17 of 17, desktop and Pixel 7 layout | [browser.json](evidence/cloud/browser.json) |
| Withdrawal racing the lever | 8 of 8 consistent; withdrawal won 6, lever won 2 | [race.json](evidence/cloud/race.json) |
| Per-address desk limit | 14 at once from one address: 8 accepted, 6 refused | [rate-limits.json](evidence/cloud/rate-limits.json) |
| Public exhibits | 10 of 10: receipt valid and agreeing with the case, redacted, every run traced | [exhibit-audit.json](evidence/cloud/exhibit-audit.json) |

## The twelve primitives

[PROOF.md](evidence/cloud/PROOF.md) is generated from the captured data and
points at one native run or record for each.

## The two claims worth checking closely

**A retry that ends in darkness.** In
[cases/02-native-retry](evidence/cloud/cases/02-native-retry) the stamp press
fails on its first try and succeeds on its second. The earlier steps each ran
once, the case completes, and the lamp goes from version 1 to 2 exactly once.

**Two cases, one lamp.** [concurrency.json](evidence/cloud/concurrency.json): the
second lever run was queued while the first was in motion and started 4.4 s
later, after it had finished. One case completed, the other was superseded, and
there is one effect.

## Per case

Each folder in [evidence/cloud/cases](evidence/cloud/cases) holds the request,
department results, the effect record, the event ledger, native run references,
redacted traces, the score, the signed receipt and the offline verifier's answer.

| Folder | Ends |
|---|---|
| 01-success | Completed |
| 02-native-retry | Completed, after one failed step |
| 03-permanent-rejection | Rejected, no retry |
| 04-approval-expired | Expired |
| 05-cancelled | Canceled during the sleep |
| 06-duplicate-events | Completed once despite replays |
| 07-competing-requests-1, -2 | Superseded, and completed |
| 08-department-recalled | Completed after a recall |
| 09-department-absent | Blocked |

Check any receipt yourself:

```bash
npm run verify -- evidence/cloud/cases/01-success/receipt.json
```

## Evaluations

[experiments.json](evidence/cloud/experiments.json), as returned by Inngest's API.
`notice-style` is the live experiment inside each case; `notice-style-bench` runs
both writers on six declared cases. The bench's figures include two runs per
variant made while checking the integration before the product was built. The
scorer does mark imperfect notices down: the bench's lowest accuracy is 0.67.

## Measurements

[measurements.json](evidence/cloud/measurements.json),
[executions.json](evidence/cloud/executions.json)

| | Ordinary switch | PERMIT, one successful case |
|---|---|---|
| Writes that turn the lamp off | 1 | 1, after everything else |
| Workflow runs | 0 | 8 filed, plus the Records Office |
| Step spans | 0 | 35 |
| Inngest executions | 0 | 51 |
| Filing to dark | about 0.002 ms (mean of 1,000 local writes) | about 31 s, including a scripted countersignature |

The ordinary switch is faster. That is the joke.

## Older runs, kept as they were

| Folder | What it is |
|---|---|
| [history/2026-12-22-first-cloud-run](evidence/history/2026-12-22-first-cloud-run) | The first production run. Its retry case ends **canceled**, and its two competing cases never contended for the lever. Superseded |
| [local](evidence/local) | A run against the Inngest dev server. Its run IDs do not exist in Cloud |
| [spike](evidence/spike) | One integration check made before building, not the deployed app |

## What this does not show

* No screenshots of the Inngest dashboard: it needs the owner's login. Run IDs and
  traces here were read through Inngest's API. The free plan keeps a trace for 24
  hours, so the dashboard views must be captured within a day of a run.
* A signature shows a receipt came from this ledger unaltered. It cannot by
  itself prove the listed runs happened in Inngest Cloud.
* Priority was observed once per drill run; it only reorders runs that are waiting.
* The status line's "unreachable" state is tested in code, not seen in production.
* No tests with people, and no physical phone.
