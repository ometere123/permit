"use client";

import { SavedCopy } from "./saved-copy";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useRecord } from "./api";
import { ApplyButton } from "./apply-button";
import { finished, procedure } from "./procedure";
import { SealRing } from "./seals";
import { STATUS_WORDS } from "./status";
import { TechnicalRecord } from "./technical-record";
import type { CaseView } from "@/shared/contract";
import { DEPARTMENT_NAMES, DEPARTMENTS } from "@/shared/domain";

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [running]);
  return now;
}

/** Settled once the case has ended and its receipt and traces are filed, or clearly will not be. */
const settled = (v: CaseView) =>
  finished(v) &&
  ((v.receiptSealed && v.nativeRuns.length > 0 && v.nativeRuns.every((n) => n.spans.length > 0)) ||
    Date.now() - (v.completedAt ?? v.updatedAt) > 240_000);

/**
 * The live case. With a desk it can be countersigned or withdrawn; without one
 * it is a read-only public exhibit.
 */
export function CaseRoom({ requestId, desk }: { requestId: string; desk?: string }) {
  const path = desk ? `/api/requests/${requestId}?desk=${desk}` : `/api/exhibits/${requestId}`;
  const { data: view, error, refresh } = useRecord<CaseView>(path, settled, 1100);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const now = useNow(view !== null && !finished(view));

  const act = async (name: string, work: () => Promise<unknown>) => {
    setBusy(name);
    setProblem(null);
    try {
      await work();
      refresh();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(null);
  };

  if (error && !view) {
    return (
      <div className="notice-page">
        <h1>This case file is not available.</h1>
        <p>{error.message}</p>
        <ApplyButton>Open your own desk</ApplyButton>
      </div>
    );
  }
  if (!view) return <p className="loading" role="status">Retrieving the file…</p>;

  const words = STATUS_WORDS[view.status];
  const over = finished(view);
  const stages = procedure(view);
  const observed = view.primitives.filter((p) => p.observed).length;
  const cooling = view.status === "COOLDOWN" && view.cooloffUntil ? Math.max(0, Math.ceil((view.cooloffUntil - now) / 1000)) : null;

  return (
    <div className="case room" data-lamp={view.lamp.state}>
      <header className="case-head">
        <div>
          <p className="mono">
            {view.caseNumber}
            {view.fixtures.length ? ` · drill: ${view.fixtures.join(", ")}` : ""}
            {view.priority === "urgent" ? " · urgent" : ""}
            {desk ? "" : " · public exhibit, read only"}
          </p>
          <h1 aria-live="polite">{words.line}</h1>
          {view.savedAt ? <SavedCopy at={view.savedAt} /> : null}
          {view.statusReason && words.tone === "refused" ? <p className="reason">{view.statusReason}</p> : null}
        </div>
        <p className="stopwatch">
          <span>Time spent switching off one bulb</span>
          <strong>{clock((view.completedAt ?? (over ? view.updatedAt : now)) - view.createdAt)}</strong>
        </p>
      </header>

      <div className="case-stage">
        <section className="case-lamp" aria-label="The lamp and its procedures">
          <SealRing on={view.lamp.state === "ON"} proofs={view.primitives} />
          <p className="hint">
            {observed} of 12 seals inked from this case’s record.{" "}
            {over && observed < 12 ? "The record below says why the others did not fire." : ""}
          </p>
        </section>

        <section className="case-line" aria-label="Procedure">
          {desk && view.approval.nonce ? (
            <div className="countersign paper">
              <p>
                <strong>Your countersignature is required.</strong> Code <span className="mono">{view.approval.nonce.slice(0, 8)}</span>
                {view.approval.deadline ? ` · window shuts in ${clock(view.approval.deadline - now)}` : ""}
              </p>
              <button
                type="button"
                className="button button-primary"
                disabled={busy !== null}
                onClick={() => act("sign", () => api(`/api/requests/${view.id}/approve`, { sessionId: desk, nonce: view.approval.nonce }))}
              >
                {busy === "sign" ? "Signing…" : "Countersign"}
              </button>
            </div>
          ) : null}

          <ol className="stages">
            {stages.map((s) => (
              <li key={s.id} data-state={s.state}>
                <span className="stage-mark" aria-hidden="true" />
                <div>
                  <h2>
                    {s.title} <span className="sr-only">: {s.state}</span>
                  </h2>
                  <p>{s.note}</p>
                  {s.id === "cooled" && cooling !== null ? <p className="count">{cooling}s of mandatory reflection remain.</p> : null}
                </div>
              </li>
            ))}
          </ol>

          <div className="actions">
            {desk && !over ? (
              <button
                type="button"
                className="button button-danger"
                disabled={busy !== null}
                onClick={() => act("withdraw", () => api(`/api/requests/${view.id}/cancel`, { sessionId: desk }))}
              >
                {busy === "withdraw" ? "Withdrawing…" : "Withdraw application"}
              </button>
            ) : null}
            {over && view.receiptSealed ? (
              <Link className="button button-primary" href={`/receipt/${view.id}${desk ? `?desk=${desk}` : ""}`}>
                Open the signed receipt
              </Link>
            ) : over ? (
              <span className="hint" role="status">The Records Office is sealing the receipt…</span>
            ) : null}
            {over && desk ? (
              <Link className="button" href={`/control/${desk}`}>
                Make it go wrong
              </Link>
            ) : null}
          </div>
          {problem ? <p role="alert" className="problem">{problem}</p> : null}
        </section>
      </div>

      <section className="departments" aria-labelledby="departments-title">
        <h2 id="departments-title">Departmental attestations</h2>
        <ul>
          {DEPARTMENTS.map((dept) => {
            const filed = view.departments.find((d) => d.dept === dept);
            return (
              <li key={dept} className="paper" data-outcome={filed?.outcome ?? "NONE"}>
                <h3>{DEPARTMENT_NAMES[dept]}</h3>
                {filed ? (
                  <>
                    <p className="mark">{filed.outcome === "PASSED" ? "Passed" : "Failed"}</p>
                    <p>{filed.evidence}</p>
                    <p className="mono">run {filed.runId.slice(-8)}{filed.batchId ? ` · batch ${filed.batchId.slice(-6)}` : ""}</p>
                  </>
                ) : (
                  <p className="hint">{over ? "Never filed." : "Not yet filed."}</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {view.notice ? (
        <section className="notice paper" aria-labelledby="notice-title">
          <h2 id="notice-title">The official notice</h2>
          <p className="typed">{view.notice.text}</p>
          <p className="hint">
            Written by a deterministic template (“{view.notice.variant}” clerk). No language model was used.
          </p>
          <ul className="checks">
            {view.notice.verdict.checks.map((c) => (
              <li key={c.id} data-passed={c.passed}>
                {c.passed ? "✓" : "✗"} {c.id.replaceAll("-", " ")}
              </li>
            ))}
          </ul>
          {desk && view.feedback === null ? (
            <p className="actions">
              <span>Does this notice pass?</span>
              {[true, false].map((liked) => (
                <button
                  key={String(liked)}
                  type="button"
                  className="button"
                  disabled={busy !== null}
                  onClick={() => act("vote", () => api(`/api/requests/${view.id}/feedback`, { sessionId: desk, liked }))}
                >
                  {liked ? "It passes" : "It does not"}
                </button>
              ))}
            </p>
          ) : view.feedback !== null ? (
            <p className="hint">Your verdict was scored against this writer: {view.feedback ? "passes" : "does not pass"}.</p>
          ) : null}
        </section>
      ) : null}

      <TechnicalRecord view={view} />
    </div>
  );
}
