# Operations

## Where things run

| Piece | Resource | Plan |
|---|---|---|
| Site, API, `/api/inngest` | Vercel project `permit-illumination` | Hobby |
| Ledger | Cloudflare Worker `permit-ledger` | Workers Free |
| Database | Cloudflare D1 `permit-ledger` | D1 Free |
| Orchestration | Inngest Cloud, organisation `permit`, Production | Free |
| CI | GitHub Actions on a public repository | Free |

## Environment variables

Vercel, Production:

| Name | Secret | Purpose |
|---|---|---|
| `INNGEST_EVENT_KEY` | yes | Send events |
| `INNGEST_SIGNING_KEY` | yes | Verify Inngest's requests; read run traces |
| `PERMIT_STORE_URL` | no | Address of the ledger Worker |

Worker secrets (set by the deploy script): `RECEIPT_KEY`, `OPERATOR_KEY`.

## Releasing

Automatic deployment is **off** (`vercel.json`, `git.deploymentEnabled: false`) so
pushes do not spend the daily deployment allowance. Release by hand, only at a
verification milestone: create a production deployment of `main` from the Vercel
dashboard or API.

After a release, sync Inngest:

```bash
curl -X PUT https://permit-illumination.vercel.app/api/inngest
```

Ledger changes:

```bash
VERCEL_TEAM_SLUG=<team> VERCEL_PROJECT_NAME=permit-illumination npm run deploy:ledger
```

The script creates the database if missing, applies migrations, deploys and sets
secrets. The operator key is written to the gitignored `.local/operator-key`.
After a fresh key pair, commit `shared/receipt-key.json`; receipts signed by an
older key no longer verify against the new one.

## Checking health

`GET /api/status` reports whether Inngest and the ledger answer, today's public
desks, cases and drills, today's spend against the daily allowance, the usage
last read from Inngest, whether new work is admitted (`closed` is `day` or
`month` when not) and the deployed revision.

## Free-tier budget

Measured on 22 December 2026 from Inngest account usage
([executions.json](evidence/cloud/executions.json)):

| What | Executions | Charged by the ledger |
|---|---|---|
| One case that completes | 51 | 65 |
| One preview (per debounce window) | 2, measured by the debounce drill | 3 |
| Debounce drill | 2 | 5 |
| Priority and throttle drill | 12 | 20 |
| Batching drill | 6 | 15 |
| Both writers on six cases | 72 | 80 |

| Limit | Allowance | How PERMIT stays inside |
|---|---|---|
| Inngest executions | 50,000 a calendar month | 4,000 public a day, 1,300 more held back for late first visits; hard stop at 45,000 |
| Inngest concurrent steps | 5 | Audits throttled to 20 a minute; one Records clerk at a time |
| Inngest event batching | 5 events / 30 s | Batch of 5 / 3 s |
| Inngest trace retention | 24 hours | The Records Office copies traces into D1 as cases end |
| Vercel Hobby | non-commercial; 100 deployments a day, shared by the whole account | Manual releases |
| D1 free | daily read and write limits shared by the account | Small rows, bounded visitors |

**Capacity to the judging livestream.** About 58 cases a day, each with its
preview, at the default allowance, and about 18 more from the reserve. Spending
every day's allowance and reserve from 22 December would reach the month's hard
stop, which then holds. The month's figure resets on 1 January. Spending the whole
allowance on one day does not borrow from the next.

**The reserve.** When the day's allowance is gone, an address that has used
almost nothing today may still open one desk (60 a day) and file one case (1,300
executions a day, at most 100 per address). It is a fence, not an identity check:
someone with many addresses can spend it, and nothing more than that.

To change a figure, edit `vars` in `worker/wrangler.jsonc` and run
`deploy:ledger`. No web deployment is needed.

Nothing here requires a payment method. Do not upgrade a plan to work around a
limit: pause admission instead. Verify limits on the providers' pricing pages
before relying on them; they change.

## For the livestream

On 29 December, check `GET /api/status` beforehand. If `onReserve` is true or `closed` is `day`, raise
`PUBLIC_EXECUTIONS_PER_DAY` (ceiling 6,000) and redeploy the ledger, or present
with the operator key, which does not draw on the public's day.

## Saved copy of the exhibits

`npm run evidence` writes `shared/snapshot.json`: the public exhibits and their
signed receipts. The site serves it, labelled with its date, only when the
ledger cannot answer. It reaches production with the next web deployment.

## Recovery

| Symptom | Likely cause | Action |
|---|---|---|
| `/api/inngest` returns 500 | Signing key missing in Vercel | Add it, redeploy, sync |
| Filing answers "could not complete" | Event key missing or ledger unreachable | Check variables; `GET /api/status` |
| Cases sit at SUBMITTED | Functions not synced | Sync again, check the Inngest app list |
| Ledger refuses the site | OIDC vars do not match team or project | Re-run `deploy:ledger` with the right names |
| Lamp will not switch | A condition is missing | The case page names it; this is intended |
| Deployment refused, `api-deployments-free-per-day` | The account's 100 a day are used, by any project | Wait for the window to roll; do not upgrade |
