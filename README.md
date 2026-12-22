# PERMIT — Department of Illumination

**To switch off one light bulb, you need a permit, four departments and a
mandatory pause in case you have feelings about it.**

PERMIT is a fictional government department that turns a single click into a real
durable workflow: a sealed application, a photometric audit, your countersignature,
four departments, a mandatory cooling-off period, a graded official notice and,
eventually, the lever. The bulb goes dark only when every one of those has actually
happened.

It is built for the Inngest *12 Days of Workflows* build-a-thon. All twelve
primitives do a job the case cannot finish without, or can be provoked on demand
from the stress desk.

| | |
|---|---|
| Public site | https://permit-illumination.vercel.app |
| The film | [public/demo/permit-demo.mp4](public/demo/permit-demo.mp4), about two and a half minutes, with sound and captions. Every app screen is footage of the live site; the rest is clearly cartoon. Made by [film/](film/README.md), voices by [elevenlabs.io](https://elevenlabs.io) |
| Live workflow | Runs in Inngest Cloud. [EVIDENCE.md](EVIDENCE.md) says what was observed there; [PROOF.md](evidence/cloud/PROOF.md) points at a run for each primitive |
| Licence | [MIT](LICENSE) |

## The twelve primitives

| Day | Primitive | API | Why the case needs it | Source |
|---|---|---|---|---|
| 1 | Durable steps | `step.run` | A jammed stamp press retries without repeating the stamp already on file | [process-case](src/inngest/functions/process-case.ts) |
| 2 | Fail fast | `NonRetriableError` | A blank form, or a lamp already off, is refused once and never retried | [process-case](src/inngest/functions/process-case.ts) |
| 3 | Invoke | `step.invoke` | The case waits for the Photonic Audit's answer | [photonic-audit](src/inngest/functions/photonic-audit.ts) |
| 4 | Wait for event | `step.waitForEvent` | Nothing proceeds without your countersignature, matched on case and one-time code | [process-case](src/inngest/functions/process-case.ts) |
| 5 | Sleep and cancel | `step.sleepUntil`, `cancelOn` | A cooling-off period you can walk out of | [process-case](src/inngest/functions/process-case.ts) |
| 6 | Concurrency keys | `concurrency.key` | One lever in motion per lamp | [pull-lever](src/inngest/functions/pull-lever.ts) |
| 7 | Throttling | `throttle` | One photometer: audits start at most once every three seconds | [photonic-audit](src/inngest/functions/photonic-audit.ts) |
| 8 | Debounce | `debounce` | The preview clerk reads only the draft you stopped typing | [preview-clerk](src/inngest/functions/preview-clerk.ts) |
| 9 | Fan-out | `step.sendEvent` | Four departments, four independent runs | [department-office](src/inngest/functions/department-office.ts) |
| 10 | Priority | `priority.run` | Urgent files overtake routine ones in the audit queue | [photonic-audit](src/inngest/functions/photonic-audit.ts) |
| 11 | Batching | `batchEvents` | Department stamps reach the ledger in batches | [stamp-ledger](src/inngest/functions/stamp-ledger.ts) |
| 12 | Agent evals | `group.experiment`, `step.score` | Two notice writers compete and an independent scorer grades them | [process-case](src/inngest/functions/process-case.ts) |

**About the "agent" in agent evals:** the two notice writers are deterministic
templates, not a language model. The experiment, variant selection and scoring are
Inngest's own; the text generation costs nothing and calls no model.

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|same-origin JSON, HttpOnly cookie| V[Next.js on Vercel]
  V -->|send events| I[Inngest Cloud]
  I -->|signed requests to /api/inngest| V
  V -->|short-lived Vercel OIDC token| W[Cloudflare Worker]
  W --> D[(D1 ledger)]
```

* The browser never talks to the database or the Worker.
* The Worker accepts a token only from this Vercel project's production
  environment, so no shared service password exists.
* D1 is the authority. Inngest orchestrates; the final switch is a conditional
  write in D1, so a duplicate, a retry or a race cannot switch a lamp twice.
* Receipts are signed (Ed25519) by the Worker and can be checked offline.

## One case, start to finish

```mermaid
sequenceDiagram
  actor P as Petitioner
  participant C as process-case
  participant A as photonic-audit
  participant O as department-office ×4
  participant S as stamp-ledger
  participant L as pull-lever
  participant R as records-clerk
  P->>C: case.requested
  C->>C: validate (or refuse for good), stamp twice
  C->>A: step.invoke (throttled, prioritised)
  A-->>C: the bulb was glowing
  P->>C: approval.granted (waitForEvent)
  C->>O: fan-out
  O->>S: attestation.stamped (batched)
  S-->>C: cohort.reconciled
  C->>C: sleepUntil cooling-off (cancellable)
  C->>C: experiment writes notice, score it
  C->>L: step.invoke (one per lamp)
  L->>L: conditional write: ON → OFF, once
  C-->>R: function.finished
  R->>R: file native run traces, seal receipt
```

## When a message goes missing

The ledger is written before Inngest is told, so an unconfirmed send never undoes
or fails anything.

- A send is tried three times. A filing that is still unconfirmed is kept as
  filed, and sent again when the same submission is repeated or its owner opens
  the case. A second delivery cannot start a second run.
- A countersignature also has a second route: the waiting run reads the ledger
  between waits. A withdrawal holds from the moment the ledger takes it, because
  the lever checks.
- A filing that never arrives is closed as failed, with the reason, when its
  owner next looks after the case deadline.

Nothing sweeps for stranded cases in the background: a case nobody opens again
stays filed until it is deleted with its desk. These faults are injected in
[tests/store/dispatch.test.ts](tests/store/dispatch.test.ts).

## Run it locally

No accounts, keys, Docker or paid services. Node 22 or later.

```bash
git clone https://github.com/ometere123/permit && cd permit && npm ci
```

Then three terminals:

```bash
npm run dev:store
```

```bash
npm run dev:local
```

```bash
npm run dev:inngest
```

Open http://localhost:3000. The Inngest dev server dashboard is at
http://localhost:8288.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit, ledger transaction, race and authorisation tests (real SQLite through Miniflare) |
| `npm run test:e2e` | Browser journeys, accessibility, phone layout and API refusals against the local stack |
| `npm run scenarios` | Sixteen end-to-end scenarios against a running site (`--base`, `--only`, `--out`) |
| `npm run evidence` | Publish a run's cases as exhibits and save their public bundles and proof matrix |
| `npm run demo` | Record a plain silent walkthrough (into `.local/demo`) and the screenshots from a live site |
| `npm run journey` | One application on a live site as an ordinary guest, with its run references and receipt saved |
| `npm run verify -- receipt.json` | Check a downloaded receipt offline |
| `npm run lint`, `npm run typecheck`, `npm run build` | The usual gates |
| `npm run deploy:ledger` | Create or update the D1 database and Worker ([OPERATIONS.md](OPERATIONS.md)) |

## Calling the Department from your own code

```bash
curl -s -X POST https://permit-illumination.vercel.app/api/session -H 'content-type: application/json' -d '{}'
```

The response carries a `sessionId` and a `token`. Send the token as
`Authorization: Bearer …` to `POST /api/requests`, then poll
`GET /api/requests/:id?desk=:sessionId&after=:seq`. Event names and payload
schemas are typed in [src/inngest/events.ts](src/inngest/events.ts).
[scripts/lib/guest.ts](scripts/lib/guest.ts) is a complete client.

## Documents

* [EVIDENCE.md](EVIDENCE.md) — what was observed, where, and what was not
* [ACCEPTANCE.md](ACCEPTANCE.md) — all 44 acceptance criteria, one by one
* [SECURITY.md](SECURITY.md) — boundaries and abuse limits
* [OPERATIONS.md](OPERATIONS.md) — deployment, free-tier budget, recovery
* [CONTINUATION.md](CONTINUATION.md) — where the work stands for the next engineer

All lamps are virtual. No department here is real.
