# Security

PERMIT switches a virtual lamp. It holds no accounts, payments or personal data
beyond a short reason a visitor types, and it controls no physical device.

## Boundaries

| Boundary | Control |
|---|---|
| Browser → Vercel | Same-origin JSON only, 2 KB bodies, typed identifiers, plain refusals with no internals |
| Visitor → their desk | Random session, token held in an HttpOnly cookie; only its hash is stored; checked on every call |
| Inngest → `/api/inngest` | Official SDK request-signature verification (`INNGEST_SIGNING_KEY`) |
| Vercel → ledger | Vercel OIDC token, checked for issuer, audience, subject (this project, production), expiry and signature |
| Operator actions | Separate operator key, compared inside the Worker |
| Ledger → D1 | Parameterised statements; database triggers refuse rewriting a filed application |

## Integrity

* A filed application is hashed and immutable.
* A countersignature needs the case id and a one-time nonce inside an open window.
* The switch is a single conditional batch: approval, four passed and reconciled
  departments, a served cooling-off, a written and graded notice, open deadline,
  no withdrawal, and the expected lamp version. Cancel and commit race on the
  same row; exactly one wins.
* The ledger, not the workflow, sets the length of the cooling-off and grades the
  notice. A database trigger refuses to darken a lamp for any other case, even
  if the Worker's own guard were wrong. A low score does not block the switch; a
  missing evaluation does. The ledger cannot see whether Inngest accepted a
  score.
* A submission key opens at most one case. Desk and drill limits are checked
  inside the inserting transaction, so simultaneous requests cannot exceed them.
* Receipts are signed with a key that exists only as a Worker secret. The public
  half is committed in `shared/receipt-key.json`. A valid signature shows the
  receipt is unaltered and came from this ledger; it does not by itself prove
  the listed runs happened in Inngest Cloud.

## Abuse and cost limits

Defaults and ceilings are in [shared/limits.ts](shared/limits.ts); the live
figures are `vars` in [worker/wrangler.jsonc](worker/wrangler.jsonc). All are
enforced in the ledger, inside the transaction that admits the work.

| Fence | Figure |
|---|---|
| Public desks per UTC day | 400 (ceiling 2,000) |
| Desks per address per hour | 8 |
| Executions the public may start per UTC day | 4,000 (ceiling 6,000) |
| One address's share of that | 1,000 |
| Reserve once the day is spent | 1,300 (100 per address) and 60 desks (one per address) |
| Month's hard stop for the public | 45,000 of 50,000 |
| Month's hard stop for the owner's runs | 48,000 |
| Per desk | 3 cases, 6 drills, 40 draft edits |
| Writes per address per minute | 60 |

A case is charged 65 executions, a drill 5 to 80 and a preview 3, rounded up from
measured costs. A preview is reserved against the day, the address and the month
before the edit is announced to Inngest, once per debounce window; a refused
preview leaves the draft saved and filing unaffected, though the desk goes on
saying it is waiting for you to stop typing. The monthly stop uses Inngest's reported usage plus everything admitted
since that report, so it holds when the report is late or missing. A setting
that is missing or malformed falls back to its default, and none can exceed its
ceiling. Drills are fixed scripts: a visitor chooses which, never how much.

When an allowance is spent the site says which, and when it reopens. Exhibits,
receipts, the recording and the guide do not depend on any of these allowances.

Addresses are not stored. A salted daily hash is used for rate limits.

## Secrets

No secret is committed, sent to the browser or prefixed `NEXT_PUBLIC`. The
Inngest keys live in Vercel's encrypted environment variables, the receipt and
operator keys in Worker secrets.

## Reporting

Open an issue on the repository. Please do not include real credentials.
