"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useRecord } from "@/app/_ui/api";
import { Bulb } from "@/app/_ui/bulb";
import { STATUS_WORDS } from "@/app/_ui/status";
import type { SignedReceipt } from "@/shared/contract";
import type { CaseStatus } from "@/shared/domain";
import { type ReceiptReport, verifyReceipt } from "@/shared/receipt";

type Body = {
  requestId: string;
  caseNumber: string;
  status: CaseStatus;
  mode: string;
  form: { reason: string; hash: string; lampId: string };
  effect: { beforeVersion: number; afterVersion: number } | null;
  effectCount: number;
  departments: Array<{ dept: string; outcome: string }>;
  notice: { variant: string; verdict: { accuracy: number } } | null;
  primitives: Array<{ id: string; observed: boolean }>;
  runs: Array<{ runId: string; functionId: string; nativeStatus: string }>;
  limits: string[];
};

/** Alterations anyone might be tempted to make, to show the seal breaking. */
const FORGERIES: Array<[name: string, forge: (body: Body) => void]> = [
  ["Claim a different outcome", (b) => void (b.status = b.status === "COMPLETED" ? "REJECTED" : "COMPLETED")],
  ["Claim a second switch-off", (b) => void (b.effectCount += 1)],
  ["Swap a run ID", (b) => void (b.runs[0] && (b.runs[0].runId = "01FORGEDFORGEDFORGEDFORGED"))],
  ["Change the reason", (b) => void (b.form.reason += " (and the Minister agrees)")],
];

export function Receipt({ requestId, desk }: { requestId: string; desk?: string }) {
  const path = `/api/requests/${requestId}/receipt${desk ? `?desk=${desk}` : ""}`;
  const [attempt, setAttempt] = useState(0);
  const { data: signed, error } = useRecord<SignedReceipt>(`${path}${desk ? "&" : "?"}t=${attempt}`, () => true);
  const [key, setKey] = useState<JsonWebKey | null>(null);
  const [report, setReport] = useState<ReceiptReport | null>(null);
  const [forged, setForged] = useState<{ name: string; report: ReceiptReport } | null>(null);

  useEffect(() => {
    api<{ publicKey: JsonWebKey }>("/api/receipt-key").then((k) => setKey(k.publicKey), () => setKey(null));
  }, []);

  useEffect(() => {
    if (signed && key) void verifyReceipt(signed, key, { requestId }).then(setReport);
  }, [signed, key, requestId]);

  // The Records Office may still be filing; ask again shortly.
  useEffect(() => {
    if (error?.status !== 409 || attempt > 40) return;
    const timer = setTimeout(() => setAttempt((n) => n + 1), 3000);
    return () => clearTimeout(timer);
  }, [error, attempt]);

  if (!signed) {
    return (
      <div className="notice-page">
        <h1>{error && error.status !== 409 ? "No receipt for you." : "The receipt is being sealed…"}</h1>
        {error ? <p role="status">{error.message}</p> : null}
        <Link className="button" href="/">
          Back to the lamp
        </Link>
      </div>
    );
  }

  const body = signed.receipt as unknown as Body;
  const forge = async (name: string, change: (b: Body) => void) => {
    if (!key) return;
    const copy = structuredClone(signed);
    change(copy.receipt as unknown as Body);
    setForged({ name, report: await verifyReceipt(copy, key, { requestId }) });
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(signed, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `permit-${body.caseNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="receipt-page">
      <article className="paper receipt">
        <header className="form-head">
          <span className="mono">Receipt {body.caseNumber}</span>
          <h1>{STATUS_WORDS[body.status].line}</h1>
        </header>
        <div className="receipt-lamp">
          <Bulb on={body.effectCount === 0} label={body.effectCount ? "This case switched the lamp off" : "This case did not change the lamp"} />
        </div>
        <dl>
          <dt>Lamp</dt>
          <dd className="mono">{body.form.lampId}</dd>
          <dt>Effect</dt>
          <dd>{body.effect ? `ON → OFF, version ${body.effect.beforeVersion} → ${body.effect.afterVersion}, once` : "No change to the lamp"}</dd>
          <dt>Reason given</dt>
          <dd>{body.form.reason || "(left blank)"}</dd>
          <dt>Form seal</dt>
          <dd className="mono">{body.form.hash}</dd>
          <dt>Departments</dt>
          <dd>{body.departments.map((d) => `${d.dept} ${d.outcome.toLowerCase()}`).join(", ") || "never convened"}</dd>
          <dt>Notice score</dt>
          <dd>{body.notice ? `${Math.round(body.notice.verdict.accuracy * 100)}% (${body.notice.variant} writer, deterministic)` : "no notice issued"}</dd>
          <dt>Primitives recorded</dt>
          <dd>{body.primitives.filter((p) => p.observed).length} of 12</dd>
          <dt>Inngest runs</dt>
          <dd>
            <ul className="runs">
              {body.runs.map((r) => (
                <li key={r.runId}>
                  {r.functionId} <span className="pill">{r.nativeStatus}</span> <span className="mono">{r.runId}</span>
                </li>
              ))}
            </ul>
          </dd>
          <dt>Signature (Ed25519)</dt>
          <dd className="mono">
            key {signed.keyId} · digest {signed.digest}
          </dd>
        </dl>
      </article>

      <section className="verify" aria-labelledby="verify-title">
        <h2 id="verify-title">Verification, in your browser</h2>
        {report ? (
          <p className="verdict" data-valid={report.valid} role="status">
            {report.valid ? "Signature and contents verified." : "This receipt does not verify."}
          </p>
        ) : (
          <p role="status">Checking…</p>
        )}
        <ul className="checks">
          {report?.checks.map((c) => (
            <li key={c.id} data-passed={c.passed}>
              {c.passed ? "✓" : "✗"} {c.detail}
            </li>
          ))}
        </ul>
        <p className="hint">{report?.warning}</p>

        <h3>Try to forge it</h3>
        <p className="actions">
          {FORGERIES.map(([name, change]) => (
            <button key={name} type="button" className="button button-small" onClick={() => void forge(name, change)}>
              {name}
            </button>
          ))}
        </p>
        {forged ? (
          <p className="verdict" data-valid={forged.report.valid} role="status">
            {forged.name}:{" "}
            {forged.report.valid
              ? "accepted (that should not happen)."
              : `rejected. Failed: ${forged.report.checks.filter((c) => !c.passed).map((c) => c.id).join(", ")}.`}
          </p>
        ) : null}

        <p className="actions">
          <button type="button" className="button button-primary" onClick={download}>
            Download receipt
          </button>
          {desk ? (
            <Link className="button" href={`/case/${requestId}?desk=${desk}`}>
              Back to the case
            </Link>
          ) : (
            <Link className="button" href={`/exhibits/${requestId}`}>
              Open the case file
            </Link>
          )}
        </p>
        <p className="hint">Offline, from a clone of the repository:</p>
        <pre tabIndex={0} aria-label="Offline verification command">npm run verify -- permit-{body.caseNumber}.json</pre>
      </section>
    </div>
  );
}
