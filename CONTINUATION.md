# Continuation

For whoever picks this up next. Deadline: **23 December, 11:59 p.m. ET**
(24 December 04:59 UTC).

## State

| Area | State |
|---|---|
| Workflow (9 functions, 12 primitives) | Built. Exercised against the local Inngest dev server |
| Ledger Worker and D1 | Deployed to Cloudflare. Unauthenticated calls answer 401 |
| Site (six pages and exhibits) | Deployed once to https://permit-illumination.vercel.app |
| Live workflow in Inngest Cloud | **Not connected.** See the blocker |
| Tests | Unit, ledger, browser, accessibility and API refusal tests; CI in `.github/workflows/ci.yml` |

## Blocker (needs the owner)

Add `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` to the Vercel project for
**Production**:
https://vercel.com/delealufejoel-4184s-projects/permit-illumination/settings/environment-variables

Until then `/api/inngest` returns 500 and filing a case cannot start a run.

## Then, in order

1. Create one production deployment of `main` (auto-deploy is off on purpose).
2. `curl -X PUT https://permit-illumination.vercel.app/api/inngest`
3. `npm run scenarios -- --base https://permit-illumination.vercel.app --out evidence/cloud`
   with `PERMIT_OPERATOR_KEY` set from `.local/operator-key` (or redeploy the
   ledger to rotate it).
4. Confirm the experiment and scores appear in Inngest Cloud.
5. Publish a few finished cases as exhibits (`POST /api/exhibits`).
6. Update EVIDENCE.md and ACCEPTANCE.md from what was observed.
7. Record the walkthrough; screenshots from the live site.

## Rules to keep

* Commit and push to `main`; author `PAPITO`; no AI attribution lines.
* Never enable Vercel auto-deploy. Release by hand at milestones only.
* Touch only PERMIT's own cloud resources.
* No credentials, account names or the Worker address in tracked files.
* Do not submit the competition entry; the owner does that.
