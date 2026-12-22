# Acceptance tracking

All 44 gates from the PRD, assessed one by one against production. Updated 22
December 2026.

**Status words**

* **Verified** — checked where the criterion asks for it.
* **Owner** — prepared; the last step is deliberately the owner's.

**Count:** 43 verified, 1 with the owner (P-44). Limits on what each check shows
are in the last column.

**Revision:** the deployed site is `b4e6f1a`, the ledger `3ad575a`. The scenario
suite ran on `5ce4908`/`151f14f`; the browser tests, a guest's application and
the fail-fast and debounce scenarios ran on `be2e410`/`3ad575a`; since then the
site changed only the film and the guide's line about it. P-13's race and
P-28's address limit were measured on `efab56a`/`151f14f`. The full table is in
[EVIDENCE.md](EVIDENCE.md).

**Engineering is complete; the entry is not submitted.** What remains is the
owner's: ask about eligibility from Nigeria (unresolved), fill in the form and
send it.

Shorthand: *store* = `tests/store/store.test.ts`; *scenario x* = scenario `x` in
[evidence/cloud/scenarios.json](evidence/cloud/scenarios.json); *browser* =
`e2e/permit.spec.ts` and *edge* = `e2e/api.spec.ts`, run against the public site
([browser.json](evidence/cloud/browser.json)); *case nn* = a folder in
[evidence/cloud/cases](evidence/cloud/cases).

## Workflow primitives

| ID | Condition | Status | Implementation | Check and observed result | Limitation |
|---|---|---|---|---|---|
| P-01 | Landing makes the task obvious; bulb ON | Verified | `app/page.tsx` | browser, desktop and phone: heading, lit bulb and button in first view | "Five seconds" not tested with people |
| P-02 | Guest session without signup; distinct session and lamp ids | Verified | `worker/src/visitor.ts` | store "isolated sessions"; every scenario opens one | — |
| P-03 | Preview emits real draft edits; debounce coalesces | Verified | `app/desk/[session]/desk.tsx`, `preview-clerk.ts` | scenario debounce, also on the final revision: 6 edits, 1 Cloud run, revision 6 | — |
| P-04 | Form hash, version, request id persisted | Verified | `worker/src/workflow.ts`, `0002_immutability.sql` | store "freezes the application"; case 01 `request.json` | — |
| P-05 | Case functions genuinely registered in Inngest | Verified | `src/inngest/functions/`, `app/api/inngest/route.ts` | Sync accepted; a native run is recorded for all 8 functions: 7 in the suite, `records-clerk` in the [guest journey](evidence/cloud/guest-journey/inngest-runs.json) | — |
| P-06 | Successful step preserved after a later failure | Verified | `process-case.ts` | scenario retry, case 02: press failed then succeeded, earlier steps once, case completed | — |
| P-07 | NonRetriableError, no retries or effect | Verified | `process-case.ts` | case 03: run failed after one attempt, lamp unchanged; scenario already-off; repeated on the final revision | — |
| P-08 | `step.invoke` child trace and parent result | Verified | `photonic-audit.ts` | case 01 trace: `call-photonic-audit`, type INVOKE | — |
| P-09 | Wait correlated by case; wrong approval rejected | Verified | `process-case.ts` | scenario wrong-approval: wrong code and other desk refused, still waiting | — |
| P-10 | Approval timeout expires, no auto-approval | Verified | `process-case.ts` | case 04: EXPIRED, late signature refused | Drill uses a 20 s window; the normal one is 300 s |
| P-11 | Native sleep before commit | Verified | `process-case.ts` | case 01 trace: `ceremonial-cooling-off`, type SLEEP | — |
| P-12 | `cancelOn` terminates a waiting case | Verified | `process-case.ts` | case 05: run CANCELLED, lever never ran | — |
| P-13 | Cancel/commit race resolved by conditional state | Verified | `worker/src/visitor.ts`, `workflow.ts` | [race.json](evidence/cloud/race.json): 8 of 8 consistent, both sides won some; store "cancel against commit" | 8 trials, not an exhaustive interleaving |
| P-14 | Concurrency key per lamp; single OFF | Verified | `pull-lever.ts` | [concurrency.json](evidence/cloud/concurrency.json): second run waited 15.2 s behind the first; one effect | — |
| P-15 | Throttle measured from actual runs | Verified | `photonic-audit.ts` | gaps 2906–3412 ms, mean about 3.2 s, for 1 start per 3 s | — |
| P-16 | Debounce count measured; no fake preview | Verified | `preview-clerk.ts` | 6 to 1; the preview shown is the one the run wrote | — |
| P-17 | Distinct department events, deduplicated | Verified | `department-office.ts` | case 01: 4 departments, 4 runs; scenario duplicate; store "records each attestation once" | — |
| P-18 | Missing department prevents commit; bounded recovery | Verified | `process-case.ts` | case 08: recalled once, completed; case 09: BLOCKED, lamp ON | — |
| P-19 | Priority on the same queue, under bounded load | Verified | `photonic-audit.ts` | urgent file sent 6th started 2nd ([drill-runs.json](evidence/cloud/drill-runs.json)) | One bounded load per run; only waiting runs can be overtaken |
| P-20 | `batchEvents` with caps and counts | Verified | `stamp-ledger.ts` | 12 events in batches of 5, 5, 2; cap 5 or 3 s | — |
| P-21 | Cloud `group.experiment` selects a variant; output and reference recorded | Verified | `process-case.ts` | [experiments.json](evidence/cloud/experiments.json); case 01 `score.json` | No dashboard screenshot |
| P-22 | `step.score` submits a computed score; Cloud eval observed | Verified | `process-case.ts`, `shared/notice.ts` | Scores per variant returned by Inngest's API | No dashboard screenshot |

## Product and proof

| ID | Condition | Status | Implementation | Check and observed result | Limitation |
|---|---|---|---|---|---|
| P-23 | Normal cases traverse the required primitives; adverse branches separate | Verified | `shared/primitives.ts` | case 01: ten seals from filing; debounce comes from typing, fail-fast from its own drill | Fail-fast can never fire on a valid case |
| P-24 | Writer labelled deterministic; scorer catches bad output | Verified | `shared/notice.ts` | `tests/unit/notice.test.ts`; Cloud bench minimum accuracy 0.67; receipt says no model | — |
| P-25 | Final transition checks form, departments, deadline, cancel, lamp version | Verified | `worker/src/workflow.ts`, `0003_guards.sql` | store "will not move without", "exactly once" | Refusals proven in the ledger tests |
| P-26 | Duplicate or retry causes no second effect | Verified | idempotency key, event ids, conditional write | scenario duplicate: one run, one effect | — |
| P-27 | Losing case does not overwrite | Verified | `worker/src/workflow.ts` | scenario compete: SUPERSEDED, one effect | — |
| P-28 | API checks scope, nonce, size, idempotency, rates | Verified | `src/server/http.ts`, `worker/src/visitor.ts` | edge; scenario concurrent: ten copies, one case; [rate-limits.json](evidence/cloud/rate-limits.json); a preview is charged before it is announced ([preview-charge.json](evidence/cloud/preview-charge.json), store tests) | A client with many addresses is bounded by the daily allowance, not the address limit |
| P-29 | Unsupported stress commands and cross-session requests refused | Verified | `app/api/stress`, `http.ts` | edge: 400, 401/403, lamp unchanged | — |
| P-30 | Cloud connection visible; offline honest; nothing simulated labelled live | Verified | `src/server/usage.ts`, `app/_ui/connection.tsx` | Production reports `connected` from a real call; `tests/unit/connection.test.ts`; CI copy says local | "Unreachable" not seen in production |
| P-31 | Public deployment without paid signup; public repo, README, licence | Verified | Vercel, `LICENSE` | Scenarios and browser tests run as guests; repository public, MIT | — |
| P-32 | Routes work after refresh, mobile and keyboard; reduced motion | Verified | `app/`, `globals.css` | browser: refresh, Pixel 7, keyboard, reduced motion, axe WCAG 2 AA. A landing page that ran 35px past a phone's edge was found and fixed on 22 December, with the test corrected to catch it | No physical device |
| P-33 | Timeline maps all twelve to proof or not-run | Verified | `app/_ui/technical-record.tsx` | Every exhibit lists each with its run or "Not run" | — |
| P-34 | Readable pending, failure, rejected, canceled, expired, completed | Verified | `app/_ui/status.ts` | browser opens every exhibit: completed, rejected, expired, canceled, superseded, blocked | No case has ended FAILED, so that page is untested |
| P-35 | Stress bench triggers native adverse conditions within bounds | Verified | `app/control/`, `src/server/drills.ts` | scenarios; 22 of 22 drill runs confirmed by Inngest | — |
| P-36 | Receipt has subject, revision, trace refs, effect, evaluator evidence | Verified | `shared/receipt.ts` | case receipts: scope, form revision, run ids, effect, notice and experiment reference | — |
| P-37 | Offline verifier rejects altered or wrong-scope receipts; warns | Verified | `scripts/verify.ts` | store tamper cases; browser runs the tool on genuine and forged files | — |
| P-38 | Fresh clone and scenario runner work with free local setup | Verified | README, `ci.yml` | CI on a clean runner: 16 of 16 scenarios, 60 checks, browser tests | — |
| P-39 | Typed event schema and external-style example | Verified | `src/inngest/events.ts`, `scripts/lib/guest.ts` | typecheck; scenarios use the guest client | — |
| P-40 | Unit, integration, browser and race tests; CI gates | Verified | `tests/`, `e2e/`, `ci.yml` | 74 unit and ledger tests; CI lint, typecheck, test, build, end to end | CI holds no Cloud secrets, by design |
| P-41 | Baseline comparison and cap measurements with denominators | Verified | `scripts/measure.ts` | [measurements.json](evidence/cloud/measurements.json), [executions.json](evidence/cloud/executions.json) | — |
| P-42 | No secrets; no billed infrastructure or real effects | Verified | `.gitignore` | Scan of files and history found no key; all services free tier; lamps virtual | An account name is in the history of one commit (`49d593c`), since removed from the files |
| P-43 | Demo, twelve proof pointers, deployed URL and repo | Verified | `public/demo/`, [PROOF.md](evidence/cloud/PROOF.md) | 2 min 32 s film; its app footage was recorded from the public site, and speeded waits are labelled; a run for each primitive | Footage recorded on `be2e410`, desktop layout |
| P-44 | Pitch and form content; geography, terms, cutoff verified or unresolved | Owner | [docs/SUBMISSION.md](docs/SUBMISSION.md) | Cutoff verified; Nigerian eligibility and terms marked unresolved; contact route given | The owner asks, reviews and submits |
