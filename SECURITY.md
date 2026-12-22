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

Set in [shared/domain.ts](shared/domain.ts) and enforced in the ledger:

* 40 public sessions a day, 8 per address per hour
* 3 cases and 6 drills per desk; 150 public cases and 200 public drills in total
* 80 draft edits per desk; 60 writes a minute per address
* New work pauses at 25,000 Inngest executions in the month
* Drills are fixed scripts: a visitor chooses which, never how much

Addresses are not stored. A salted daily hash is used for rate limits.

## Secrets

No secret is committed, sent to the browser or prefixed `NEXT_PUBLIC`. The
Inngest keys live in Vercel's encrypted environment variables, the receipt and
operator keys in Worker secrets.

## Reporting

Open an issue on the repository. Please do not include real credentials.
