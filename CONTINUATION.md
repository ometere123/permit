# Continuation

For whoever picks this up next. Deadline: **23 December, 11:59 p.m. ET**
(24 December 04:59 UTC).

## State

| Area | State |
|---|---|
| Workflow (8 functions, 12 primitives) | Running in Inngest Cloud through the deployed app |
| Ledger Worker and D1 | Deployed from `3ad575a` |
| Site | https://permit-illumination.vercel.app serves `b4e6f1a` |
| Evidence | Captured from production: [EVIDENCE.md](EVIDENCE.md), [ACCEPTANCE.md](ACCEPTANCE.md) |
| Tests | Unit, ledger, browser, accessibility and API refusal tests; CI in `.github/workflows/ci.yml` |
| Submission | **Not submitted.** The owner does that: [docs/SUBMISSION.md](docs/SUBMISSION.md) |

No engineering work is outstanding.

## The owner's part

See "Before pressing submit" in [docs/SUBMISSION.md](docs/SUBMISSION.md). Ask
Inngest about eligibility from Nigeria; it is not published.

## If something has to change

1. Deploy only if the site itself changed; one production deployment of `main`,
   then `curl -X PUT https://permit-illumination.vercel.app/api/inngest`.
2. `GET /api/status`: `revision` must be the deployed commit.
3. `npm run journey -- --base https://permit-illumination.vercel.app` (one guest,
   about 55 executions).
4. `PERMIT_BASE_URL=… npx playwright test --trace off`.
5. A change to the workflow or ledger also needs the scenarios it touches:
   `npm run scenarios -- --base … --only … --out <new folder>`.
6. Update the revision table in EVIDENCE.md and `evidence/cloud/revisions.json`.

Vercel's free plan allows 100 deployments a day across the whole account, and
other projects on it have used them up before. Do not upgrade to get around it.

## Rules to keep

* Commit and push to `main`; author `PAPITO`; no AI attribution lines.
* Never enable Vercel auto-deploy. Release by hand at milestones only.
* Touch only PERMIT's own cloud resources.
* No credentials, account names or the Worker address in tracked files.
* Do not submit the competition entry; the owner does that.
