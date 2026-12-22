# Acceptance tracking

All 44 gates from the PRD, assessed one by one. Updated 22 December 2026.

**Status words**

* **Verified** — checked where the criterion asks for it.
* **Local** — passes against the real Inngest dev server and SQLite ledger; not
  yet observed in Inngest Cloud.
* **Partial** — some of it is shown; the gap is named.
* **Open** — not done.

**Count:** 13 verified, 23 local, 7 partial, 1 open. Not complete.

Shorthand: *store* = `tests/store/store.test.ts`, *scenario x* = `npm run scenarios -- --only x`
with results in [evidence/local/scenarios.json](evidence/local/scenarios.json),
*browser* = `e2e/permit.spec.ts`, *edge* = `e2e/api.spec.ts`.

## Workflow primitives

| ID | Condition | Status | Implementation | Check and observed result | Limitation |
|---|---|---|---|---|---|
| P-01 | Landing makes the task obvious; bulb ON | Verified | `app/page.tsx` | browser, desktop and phone: heading, lit bulb and button in first view | "Five seconds" not tested with people |
| P-02 | Guest session without signup; distinct session and lamp ids | Verified | `worker/src/visitor.ts` | store "isolated sessions"; public site returned 201 | — |
| P-03 | Preview emits real draft edits; debounce coalesces | Local | `app/desk/[session]/desk.tsx`, `preview-clerk.ts` | scenario debounce: 6 edits, 1 run, revision 6 | — |
| P-04 | Form hash, version, request id persisted | Verified | `worker/src/workflow.ts`, `0002_immutability.sql` | store "freezes the application" | — |
| P-05 | Case functions genuinely registered in Inngest | Local | `src/inngest/functions/`, `app/api/inngest/route.ts` | Dev server registered the app; native runs filed per case | Not synced to Cloud |
| P-06 | Successful step preserved after a later failure | Local | `process-case.ts` | scenario retry: press failed once, earlier steps once, 2 stamps | — |
| P-07 | NonRetriableError, no retries or effect | Local | `process-case.ts` | scenarios invalid, already-off: one failed validation, lamp unchanged | — |
| P-08 | `step.invoke` child trace and parent result | Local | `photonic-audit.ts` | scenario success: separate audit run filed | — |
| P-09 | Wait correlated by case; wrong approval rejected | Local | `process-case.ts` | scenario wrong-approval: wrong code and other desk refused | — |
| P-10 | Approval timeout expires, no auto-approval | Local | `process-case.ts` | scenario expiry: EXPIRED, late signature refused | — |
| P-11 | Native sleep before commit | Local | `step.sleepUntil` in `process-case.ts` | Case page shows the countdown; lever runs after it | — |
| P-12 | `cancelOn` terminates a waiting case | Local | `process-case.ts` | scenario cancel: run reported cancelled, lever never ran | — |
| P-13 | Cancel/commit race resolved by conditional state | Verified | `worker/src/workflow.ts` | store "cancel against commit": exactly one winner | Exercised in SQLite through Miniflare, not against hosted D1 |
| P-14 | Concurrency key per lamp; single OFF | Local | `pull-lever.ts` | scenario compete: pulls did not overlap, one superseded | — |
| P-15 | Throttle measured from actual runs | Local | `photonic-audit.ts` | gaps 2994–3008 ms for 1 per 3 s | — |
| P-16 | Debounce count measured; no fake preview | Local | `preview-clerk.ts` | 6 to 1; the preview shown is the one the run wrote | — |
| P-17 | Distinct department events, deduplicated | Local | `department-office.ts` | scenario success: 4 attestations; store "records each attestation once" | — |
| P-18 | Missing department prevents commit; bounded recovery | Local | `process-case.ts` barrier | scenarios lost-department (one recall), absent-department (BLOCKED) | — |
| P-19 | Priority on the same queue, under bounded load | Local | `photonic-audit.ts` | urgent sent 6th, started 2nd | — |
| P-20 | `batchEvents` with caps and counts | Local | `stamp-ledger.ts` | 12 events in batches of 5, 5, 2 | — |
| P-21 | Cloud `group.experiment` selects a variant; output and reference recorded | Partial | `process-case.ts` | Recorded per case locally; Cloud experiment observed in the [spike](evidence/spike/experiment.json) | Not from the deployed app |
| P-22 | `step.score` submits a computed score; Cloud eval observed | Partial | `process-case.ts`, `shared/notice.ts` | Scores observed in Cloud in the spike | Not from the deployed app |

## Product and proof

| ID | Condition | Status | Implementation | Check and observed result | Limitation |
|---|---|---|---|---|---|
| P-23 | Normal cases traverse the required primitives; adverse branches separate | Local | `shared/primitives.ts` | browser: 11 of 12 seals on a normal case; fail-fast shown by its own drill | — |
| P-24 | Writer labelled deterministic; scorer catches bad output | Verified | `shared/notice.ts` | `tests/unit/notice.test.ts`; receipt and README say deterministic | — |
| P-25 | Final transition checks form, departments, deadline, cancel, lamp version | Verified | `worker/src/workflow.ts` | store "will not move without", "exactly once" | As P-13 |
| P-26 | Duplicate or retry causes no second effect | Local | idempotency key, event ids, conditional write | scenario duplicate: one run, lamp version 2 | — |
| P-27 | Losing case does not overwrite | Local | `worker/src/workflow.ts` | scenario compete and store test agree | — |
| P-28 | API checks scope, nonce, size, idempotency, rates | Verified | `src/server/http.ts`, `worker/src/visitor.ts` | edge, store allowance tests, scenario duplicate | Rate limit proven in the ledger test, not by load on the public site |
| P-29 | Unsupported stress commands and cross-session requests refused | Verified | `app/api/stress`, `http.ts` | edge: 400, 401/403, lamp unchanged | — |
| P-30 | Cloud connection visible; offline honest; nothing simulated labelled live | Partial | `app/api/status`, `app/_ui/connection.tsx` | browser: local copy says it is local | The connected state has not been observed; the deployed build predates this |
| P-31 | Public deployment without paid signup; public repo, README, licence | Partial | Vercel, `LICENSE` | Pages load and desks open for anyone | Filing cannot run until the keys are set |
| P-32 | Routes work after refresh, mobile and keyboard; reduced motion | Verified | `app/`, `globals.css` | browser: refresh, Pixel 7 layout, keyboard, reduced motion, axe WCAG 2 AA | Local build; no physical device |
| P-33 | Timeline maps all twelve to proof or not-run | Local | `app/_ui/technical-record.tsx` | Case page lists each with its run or "Not run" | — |
| P-34 | Readable pending, failure, rejected, canceled, expired, completed | Partial | `app/_ui/status.ts` | Words defined for every status; browser covers pending, canceled, completed | Rejected, expired and failed pages not browser-tested |
| P-35 | Stress bench triggers native adverse conditions within bounds | Local | `app/control/`, `src/server/drills.ts` | scenarios and browser cancel drill | — |
| P-36 | Receipt has subject, revision, trace refs, effect, evaluator evidence | Local | `shared/receipt.ts` | store "seals a signed receipt"; browser download | Run ids are dev-server ids |
| P-37 | Offline verifier rejects altered or wrong-scope receipts; warns | Verified | `scripts/verify.ts` | store tamper cases; browser runs the CLI on a genuine and a forged file | — |
| P-38 | Fresh clone and scenario runner work with free local setup | Partial | README, `ci.yml` | CI: clean checkout, stack up, browser tests passed | A complete CI run including all scenarios is still to be confirmed |
| P-39 | Typed event schema and external-style example | Verified | `src/inngest/events.ts`, `scripts/lib/guest.ts` | typecheck; the scenarios use the guest client | — |
| P-40 | Unit, integration, browser and race tests; CI gates | Verified | `tests/`, `e2e/`, `ci.yml` | 35 unit and ledger tests; CI lint, typecheck, test, build passed | No Cloud tests in CI, by design (no secrets there) |
| P-41 | Baseline comparison and cap measurements with denominators | Local | `scripts/measure.ts` | [measurements.json](evidence/local/measurements.json) | Cloud execution count per case not measured |
| P-42 | No secrets; no billed infrastructure or real effects | Verified | `.gitignore` | Scan of tracked files and history found no key; all services free tier; lamps virtual | An account name is in the history of one commit (`49d593c`), since removed from the files |
| P-43 | Demo, twelve proof pointers, deployed URL and repo | Open | — | — | Needs the live workflow |
| P-44 | Pitch and form content; geography, terms, cutoff verified or unresolved | Partial | [docs/SUBMISSION.md](docs/SUBMISSION.md) | Cutoff verified; Nigerian eligibility and terms marked unresolved | Owner to review and submit |
