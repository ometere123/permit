# Guest application, 22 December 2026, 07:41 UTC

Site `5ce4908`, ledger `3ad575a`. One application made in a real browser with no
account and no operator key: `scripts/journey.ts`. A later site revision changed
only the landing page's layout; the journey on it is in
[`../../cloud/guest-journey`](../../cloud/guest-journey).

- `journey.json` timeline and result
- `01`…`05` what the guest saw
- `case.json` the case as the site reports it
- `inngest-runs.json` the runs as Inngest's API reports them
- `database-readback.json` rows read from production D1
- `receipt.json`, `verification.txt` the signed receipt and the project's verifier
- `independent-verify.py`, `independent-verification.txt` the same receipt checked without project code
