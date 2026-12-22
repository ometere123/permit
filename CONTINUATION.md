# Continuation

For whoever picks this up next. Deadline: **23 December, 11:59 p.m. ET**
(24 December 04:59 UTC).

## State

| Area | State |
|---|---|
| Workflow (8 functions, 12 primitives) | Running in Inngest Cloud through the deployed app |
| Ledger Worker and D1 | Deployed, with the daily refilling allowances |
| Site | https://permit-illumination.vercel.app serves `efab56a`; `main` is ahead |
| Evidence | Captured from production: [EVIDENCE.md](EVIDENCE.md), [ACCEPTANCE.md](ACCEPTANCE.md) |
| Tests | Unit, ledger, browser, accessibility and API refusal tests; CI in `.github/workflows/ci.yml` |

## One thing outstanding: deploy `main`

On 22 December Vercel refused a deployment: the account's free plan allows 100 a
day and they were used up, mostly by other projects on the same account that
deploy on every push. Do not upgrade and do not work around it.

When it is accepted:

1. Create **one** production deployment of `main`.
2. `curl -X PUT https://permit-illumination.vercel.app/api/inngest`
3. `GET /api/status`: `revision` must be the deployed commit.
4. With `PERMIT_OPERATOR_KEY` from `.local/operator-key`:
   `npm run scenarios -- --base https://permit-illumination.vercel.app --out evidence/cloud`
5. `npm run evidence -- --base … --from evidence/cloud`, `npm run measure -- evidence/cloud`
6. `PERMIT_BASE_URL=… npx playwright test --trace off` and `npm run race -- --base … --out evidence/cloud`
7. Check `/demo/permit-demo.mp4` answers and the guide links to it. Re-record with
   `npm run demo -- --base …` only if the recording no longer matches.
8. Update the revision in EVIDENCE.md and ACCEPTANCE.md.

If it cannot be deployed in time, submit as it stands: production at `efab56a`
passed everything in EVIDENCE.md.

## The owner's part

See "Before pressing submit" in [docs/SUBMISSION.md](docs/SUBMISSION.md). Ask
Inngest about eligibility from Nigeria; it is not published.

## Rules to keep

* Commit and push to `main`; author `PAPITO`; no AI attribution lines.
* Never enable Vercel auto-deploy. Release by hand at milestones only.
* Touch only PERMIT's own cloud resources.
* No credentials, account names or the Worker address in tracked files.
* Do not submit the competition entry; the owner does that.
