# Evidence

What has been observed, where, and what has not. Updated 22 December 2026.

## What is deployed

| Piece | Revision |
|---|---|
| Site and `/api/inngest` (Vercel) | `98ef72d` |
| Ledger Worker and D1 (Cloudflare) | `7d3e215` |

[revisions.json](evidence/cloud/revisions.json) records how each was checked
against the provider. Later commits add records and documents only.

## Which run saw which revision

Each record keeps the revision it was taken on. All times are 22 December, UTC.
Everything run here was automated; no figure below comes from a human visitor.

| Record | Time | Site | Ledger |
|---|---|---|---|
| Scenario suite: 16 of 16 scenarios, 60 of 60 checks ([release](evidence/cloud/release/scenarios.json)) | 16:23 | `bdc08ee` | `7d3e215` |
| One guest application, start to finish ([release/guest-journey](evidence/cloud/release/guest-journey)) | 16:30 | `bdc08ee` | `7d3e215` |
| Browser tests: 18 of 18, desktop and Pixel 7 ([browser.json](evidence/cloud/browser.json)) | 16:42 | `98ef72d` | `7d3e215` |
| The published exhibits, case bundles, contention, drill and experiment records | 07:40 | `5ce4908` | `151f14f` |
| What one preview is charged ([preview-charge.json](evidence/cloud/preview-charge.json)) | 08:05 | `be2e410` | `3ad575a` |
| Withdrawal racing the lever: 8 of 8 consistent ([race.json](evidence/cloud/race.json)) | 07:00 | `efab56a` | `151f14f` |
| Per-address desk limit ([rate-limits.json](evidence/cloud/rate-limits.json)) | 06:49 | `efab56a` | `151f14f` |

Between `bdc08ee` and `98ef72d` the site changed only where the countersignature
button sits on a phone. Between `5ce4908` and `7d3e215` the workflow gained three
early exits for cases the ledger has already closed, and the site gained recovery
from unconfirmed sends, the seal files and the lights-out screen. The faults
behind the recovery are injected in
[dispatch.test.ts](tests/store/dispatch.test.ts), against the real route handlers
and ledger; they have not been provoked in production.

## One guest, start to finish

An automated browser on the public site, with no account and no operator key
([journey.json](evidence/cloud/guest-journey/journey.json),
`npm run journey`):

* typed a reason in 4 saves; the preview clerk read it once
* filed, countersigned, and the lamp went off 33 s after filing
* 10 runs across 7 functions, all completed, each read back from Inngest's API
  ([inngest-runs.json](evidence/cloud/guest-journey/inngest-runs.json))
* the production database holds one effect, lamp version 1 to 2, four
  departments and four ledger rows
  ([database-readback.json](evidence/cloud/guest-journey/database-readback.json))
* the signed receipt passes the project's verifier and a separate Python check
  that shares no code with it, and an altered copy is rejected
  ([independent-verification.txt](evidence/cloud/guest-journey/independent-verification.txt))

The screenshots `01` to `05` beside them are what the guest saw.

## The twelve primitives

[PROOF.md](evidence/cloud/PROOF.md) is generated from the suite's captured data
and points at one native run or record for each. The guest journey shows eleven
of them in one case; fail-fast cannot fire on a valid form, and has its own run
in the 08:27 regression. Eight of the eight functions have a captured run: seven
in the suite, the Records Office in the guest journey.

## Two claims worth checking closely

**A retry that ends in darkness.** In
[cases/02-native-retry](evidence/cloud/cases/02-native-retry) the stamp press
fails on its first try and succeeds on its second. The earlier steps each ran
once, the case completes, and the lamp goes from version 1 to 2 exactly once.

**Two cases, one lamp.** [concurrency.json](evidence/cloud/concurrency.json): the
second lever run was queued while the first was in motion and started 15.2 s
after being queued, once the first had finished. One case completed, the other
was superseded, and there is one effect.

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

All 10 published exhibits have a valid receipt that agrees with the case, are
redacted and have every run traced
([exhibit-audit.json](evidence/cloud/exhibit-audit.json)).

Check any receipt yourself:

```bash
npm run verify -- evidence/cloud/cases/01-success/receipt.json
```

## Evaluations

[experiments.json](evidence/cloud/experiments.json), as returned by Inngest's API.
`notice-style` is the live experiment inside each case; `notice-style-bench` runs
both writers on six declared cases. The figures accumulate over Inngest's
24-hour window, so they include runs made while building. The scorer does mark
imperfect notices down: the bench's lowest accuracy is 0.67. The writers are
deterministic templates, not a language model.

## Measurements

[measurements.json](evidence/cloud/measurements.json),
[executions.json](evidence/cloud/executions.json) (executions measured on
`efab56a`)

| | Ordinary switch | PERMIT, one successful case |
|---|---|---|
| Writes that turn the lamp off | 1 | 1, after everything else |
| Workflow runs | 0 | 8 filed, plus the Records Office |
| Step spans | 0 | 35 |
| Inngest executions | 0 | 51 |
| Filing to dark | about 0.001 ms (mean of 1,000 local writes) | about 32 s, including a scripted countersignature |

The ordinary switch is faster. That is the joke.

The priority drill sent five routine files and then one urgent one; the urgent
file started second. Under the throttle of one start every three seconds, the
gaps between starts were 2906 to 3412 ms, about 3.2 s on average: they are timed
inside the step, so delivery jitter moves single gaps either side of 3 s.

## Older runs, kept as they were

| Folder | What it is |
|---|---|
| [history/2026-12-22-first-cloud-run](evidence/history/2026-12-22-first-cloud-run) | The first production run. Its retry case ends **canceled**, and its two competing cases never contended for the lever |
| [history/2026-12-22-second-cloud-run](evidence/history/2026-12-22-second-cloud-run) | The suite and browser tests on `efab56a` |
| [history/2026-12-22-guest-journey-5ce4908](evidence/history/2026-12-22-guest-journey-5ce4908) | The guest journey before the phone layout fix |
| [local](evidence/local) | A run against the Inngest dev server. Its run IDs do not exist in Cloud |
| [spike](evidence/spike) | One integration check made before building, not the deployed app |

## What this does not show

* No screenshots of the Inngest dashboard: it needs the owner's login. Run IDs and
  traces here were read through Inngest's API. The free plan keeps a trace for 24
  hours, so dashboard views of these runs must be taken before about 07:30 UTC on
  23 December, or from a new application.
* A signature shows a receipt came from this ledger unaltered. It cannot by
  itself prove the listed runs happened in Inngest Cloud.
* Priority was observed once per drill run; it only reorders runs that are waiting.
* The status line's "unreachable" state is tested in code, not seen in production.
* The film’s app footage was recorded on `be2e410` by ordinary guests, in the desktop layout.
  Speeded waits are labelled on screen. The jam, the race, the lost file and the blank form
  are stress desk drills. The cartoon scenes are illustration, not evidence.
* No tests with people, and no physical phone.
