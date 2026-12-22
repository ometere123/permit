"use client";

import { SavedCopy } from "./saved-copy";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, useRecord } from "./api";
import { ApplyButton } from "./apply-button";
import { useAway } from "./away";
import { Ceremony } from "./ceremony";
import { finished, procedure } from "./procedure";
import { SealRing } from "./seals";
import { STATUS_WORDS } from "./status";
import { TechnicalRecord } from "./technical-record";
import type { CaseView } from "@/shared/contract";
import { NOTICE_VARIANTS, scoreNotice, writeNotice } from "@/shared/notice";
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

/** The same facts, the other template: what the experiment did not pick. */
function OtherClerk({ view }: { view: CaseView }) {
  const other = NOTICE_VARIANTS.find((v) => v !== view.notice!.variant)!;
  const facts = { caseRef: view.caseNumber, reason: view.reason, lampState: "ON" as const, countersigned: view.approval.approvedAt !== null };
  const text = writeNotice(other, facts);
  const verdict = scoreNotice(text, facts);
  return (
    <details>
      <summary>What the “{other}” clerk would have written</summary>
      <p className="typed">{text}</p>
      <p className="hint">
        Not picked, so not scored in Inngest. By the same checks it would pass {verdict.checks.filter((c) => c.passed).length} of{" "}
        {verdict.checks.length}, at {verdict.length} characters ({verdict.fitsLedger ? "fits" : "too long for"} the ledger).
      </p>
    </details>
  );
}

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
  const away = useAway(view, Boolean(desk));
  const [ceremony, setCeremony] = useState(false);
  const [scored, setScored] = useState<{ scored: boolean; runId: string } | null>(null);

  // Lights out plays once for the applicant, however late they come back.
  const dark = Boolean(desk) && view?.status === "COMPLETED" && view.effect !== null;
  useEffect(() => {
    const key = `permit:ceremony:${requestId}`;
    if (!dark || window.localStorage.getItem(key)) return;
    const timer = setTimeout(() => {
      window.localStorage.setItem(key, "seen");
      setCeremony(true);
    }, 900);
    return () => clearTimeout(timer);
  }, [dark, requestId]);

  // A signature on file that the run has not picked up may never have reached
  // it. While the page is open, announce it again, a few times at most.
  const signed = useRef<{ nonce: string; sent: number; tries: number } | null>(null);
  useEffect(() => {
    const mine = signed.current;
    const approvedAt = view?.approval.approvedAt;
    if (!mine || !desk || !approvedAt || view.status !== "WAITING_APPROVAL") return;
    if (mine.tries >= 3 || Date.now() - mine.sent < 8_000) return;
    mine.tries += 1;
    mine.sent = Date.now();
    api(`/api/requests/${requestId}/approve`, { sessionId: desk, nonce: mine.nonce }).catch(() => {});
  }, [view, desk, requestId]);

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
          <h1 aria-live="polite">
            {view.status === "WAITING_APPROVAL" && view.approval.approvedAt ? "Your countersignature is on file." : words.line}
          </h1>
          {view.savedAt ? <SavedCopy at={view.savedAt} /> : null}
          {view.statusReason && words.tone === "refused" ? <p className="reason">{view.statusReason}</p> : null}
          {away ? (
            <p className="away" role="status">
              <strong>While you were away ({away.seconds} s), the Department carried on:</strong> {away.steps}{" "}
              {away.steps === 1 ? "step" : "steps"} recorded{away.over ? ", and the case is closed" : ""}. No browser was needed.
            </p>
          ) : desk && !over && view.approval.approvedAt ? (
            <p className="away">
              <strong>Signed.</strong> You may close this page. The workflow runs on the server, and this desk will show what it
              did.
            </p>
          ) : null}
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
            {observed} of 12 seals inked from this case’s record. Press a seal to open its file.{" "}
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
                onClick={() => {
                  const nonce = view.approval.nonce!;
                  signed.current = { nonce, sent: Date.now(), tries: 0 };
                  void act("sign", () => api(`/api/requests/${view.id}/approve`, { sessionId: desk, nonce }));
                }}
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
            {view.status === "COMPLETED" && view.effect ? (
              <button type="button" className="button" onClick={() => setCeremony(true)}>
                Watch the lights-out
              </button>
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
            Written by a deterministic template (“{view.notice.variant}” clerk, picked by the experiment). No language model was
            used. {view.notice.verdict.length} characters:{" "}
            {view.notice.verdict.fitsLedger ? "fits the ledger’s line." : "too long for the ledger’s 280-character line."}
          </p>
          <OtherClerk view={view} />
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
                  onClick={() => act("vote", async () => setScored(await api(`/api/requests/${view.id}/feedback`, { sessionId: desk, liked })))}
                >
                  {liked ? "It passes" : "It does not"}
                </button>
              ))}
            </p>
          ) : view.feedback !== null ? (
            <p className="hint" role="status">
              Your verdict is on file: {view.feedback ? "it passes" : "it does not"}.{" "}
              {scored === null
                ? ""
                : scored.scored
                  ? `Inngest took it as the reader-approval score for the “${view.notice.variant}” writer, on run …${scored.runId.slice(-8)}.`
                  : "Inngest did not confirm the score."}
            </p>
          ) : null}
        </section>
      ) : null}

      <TechnicalRecord view={view} />
      {ceremony ? (
        <Ceremony
          view={view}
          receipt={view.receiptSealed ? `/receipt/${view.id}${desk ? `?desk=${desk}` : ""}` : null}
          onClose={() => setCeremony(false)}
        />
      ) : null}
    </div>
  );
}
