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

`GET /api/status` reports today's public sessions, case and drill counts, the
last execution usage read from Inngest, whether new work is admitted and the
deployed revision.

## Free-tier budget

| Limit | Allowance | How PERMIT stays inside |
|---|---|---|
| Inngest executions | 50,000 a month | Estimate under 80 per case; new work pauses at 25,000 |
| Inngest concurrent steps | 5 | Short steps; waits and sleeps hold no step |
| Inngest batching | 5 events / 30 s | Batch of 5 / 3 s |
| Inngest trace retention | 24 hours | The Records Office copies traces into D1 as cases end |
| Vercel Hobby | non-commercial, 100 deployments a day | Manual releases |
| D1 free | 5 GB, daily read and write limits; 10 databases an account | Small rows, bounded visitors |

Nothing here requires a payment method. Do not upgrade a plan to work around a
limit: pause admission instead. Verify limits on the providers' pricing pages
before relying on them; they change.

## Recovery

| Symptom | Likely cause | Action |
|---|---|---|
| `/api/inngest` returns 500 | Signing key missing in Vercel | Add it, redeploy, sync |
| Filing answers "could not complete" | Event key missing or ledger unreachable | Check variables; `GET /api/status` |
| Cases sit at SUBMITTED | Functions not synced | Sync again, check the Inngest app list |
| Ledger refuses the site | OIDC vars do not match team or project | Re-run `deploy:ledger` with the right names |
| Lamp will not switch | A condition is missing | The case page names it; this is intended |
