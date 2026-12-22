"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useRecord } from "@/app/_ui/api";
import { ApplyButton } from "@/app/_ui/apply-button";
import { STATUS_WORDS } from "@/app/_ui/status";
import { ConnectionLine } from "@/app/_ui/connection";
import { DrillResult } from "./drill-result";
import type { CaseView, DeskView, DraftView, DrillView } from "@/shared/contract";
import { caseNumber, type DrillKind, type Fixture, TERMINAL_STATUSES } from "@/shared/domain";

type CaseDrill = { fixture: Fixture; title: string; shows: string; expect: string; todo?: string };

/** The three worth watching first. */
const JAM: CaseDrill = {
  fixture: "stamp-outage",
  title: "Jam the stamp press",
  shows: "Durable steps",
  todo: "File it, then countersign.",
  expect: "The second stamp fails and is retried. The first is never repeated, and the case still ends in darkness.",
};
const SECOND_THOUGHTS: CaseDrill = {
  fixture: "long-cooling",
  title: "Change your mind",
  shows: "Sleep and cancel",
  todo: "File it, countersign, then withdraw during the 90-second pause.",
  expect: "The lever is never pulled. The lamp stays on.",
};

const CASE_DRILLS: CaseDrill[] = [
  { fixture: "invalid-form", title: "Submit a blank form", shows: "Fail fast", expect: "Refused once, permanently. No retries." },
  { fixture: "already-off", title: "Switch off a lamp that is already off", shows: "Fail fast", expect: "The broom cupboard lamp is already dark. Refused." },
  { fixture: "short-window", title: "Let the window shut", shows: "Wait for event", expect: "Do not countersign. After 20 seconds the case expires." },
  { fixture: "lost-department", title: "Lose a department’s file", shows: "Fan-out recovery", expect: "Paper goes missing, is recalled once, and the case completes." },
  { fixture: "absent-department", title: "A department never answers", shows: "Fan-out barrier", expect: "The case blocks. The lamp stays on." },
];

const LAB_DRILLS: Array<{ kind: Exclude<DrillKind, "replay-filing">; title: string; shows: string; expect: string }> = [
  { kind: "debounce-burst", title: "Type furiously", shows: "Debounce", expect: "Six draft edits become one preview of the last one." },
  { kind: "queue-priority", title: "Jump the queue", shows: "Priority and throttling", expect: "Five routine files, then one urgent file. Watch who is measured when." },
  { kind: "batch-flood", title: "Flood the stamp ledger", shows: "Batching", expect: "Twelve stamps arrive; none of the batches holds more than five." },
  { kind: "notice-bench", title: "Examine both notice writers", shows: "Agent evals", expect: "Six declared reasons, two writers, every score kept." },
];

const timestamp = () => Date.now();

export function ControlDesk({ sessionId, fresh }: { sessionId: string; fresh: boolean }) {
  const router = useRouter();
  const [watch, setWatch] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const desk = useRecord<DeskView>(`/api/session/${sessionId}?w=${watch}`, (d) => d.cases.every((c) => (TERMINAL_STATUSES as readonly string[]).includes(c.status)) || Date.now() - watch > 120_000, 2500);
  const drills = useRecord<DrillView[]>(`/api/stress?desk=${sessionId}&w=${watch}`, (all) => all.length === 0 || Date.now() - watch > 45_000, 2000);

  const run = async (name: string, work: () => Promise<void>) => {
    setBusy(name);
    setProblem(null);
    try {
      await work();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(null);
    setWatch(timestamp());
  };

  /** A drill case needs a reason on the form, as any case does. */
  const fileCase = async (fixture: Fixture) => {
    const current = await api<DeskView>(`/api/session/${sessionId}`);
    let draft = current.draft;
    if (!draft.reason.trim()) {
      draft = await api<DraftView>(`/api/drafts/${draft.id}/edit`, { sessionId, revision: draft.revision + 1, reason: "Routine drill, for the record." });
    }
    const filed = await api<{ requestId: string }>("/api/requests", { sessionId, revision: draft.revision, fixtures: [fixture], key: crypto.randomUUID() });
    return filed.requestId;
  };

  const countersignBoth = async (pair: string[]) => {
    for (const requestId of pair) {
      const view = await api<CaseView>(`/api/requests/${requestId}?desk=${sessionId}`);
      if (!view.approval.nonce) throw new Error("Both cases must be waiting for a countersignature. Give them a few seconds.");
      await api(`/api/requests/${requestId}/approve`, { sessionId, nonce: view.approval.nonce });
    }
  };

  if (desk.error && !desk.data) {
    return (
      <div className="notice-page">
        <h1>This desk is not available.</h1>
        <p>{desk.error.message}</p>
        <ApplyButton fresh>Open a new desk</ApplyButton>
      </div>
    );
  }
  if (!desk.data) return <p className="loading" role="status">Unlocking the stress desk…</p>;
  const { casesLeft, drillsLeft, cases, lamp } = desk.data;
  // Read from the desk's own record, so it survives a look at either case file.
  const rivals = cases.filter((c) => c.fixtures.includes("slow-lever")).slice(0, 2).reverse();
  const winner = rivals.find((c) => c.status === "COMPLETED");
  const loser = rivals.find((c) => c.status === "SUPERSEDED");
  const settled = rivals.length === 2 && rivals.every((c) => (TERMINAL_STATUSES as readonly string[]).includes(c.status));
  const atWindow = rivals.length === 2 && rivals.every((c) => c.status === "WAITING_APPROVAL");
  const file = (id: string) => (
    <Link href={`/case/${id}?desk=${sessionId}`} className="mono">
      {caseNumber(id)}
    </Link>
  );

  /** A drill that needs a lit lamp, or more filings than are left, offers a new desk instead. */
  const needs = (filings: number, litLamp: boolean) =>
    casesLeft < filings || (litLamp && lamp.state === "OFF") ? (
      <ApplyButton fresh quiet to="control">
        Needs a fresh desk
      </ApplyButton>
    ) : null;

  const caseTile = (d: CaseDrill) => (
    <li key={d.fixture} className="paper">
      <span className="mono">{d.shows}</span>
      <h3>{d.title}</h3>
      {d.todo ? <p className="todo">{d.todo}</p> : null}
      <p>{d.expect}</p>
      {needs(1, d.fixture !== "invalid-form" && d.fixture !== "already-off") ?? (
        <button
          type="button"
          className="button"
          disabled={busy !== null}
          onClick={() => run(d.fixture, async () => router.push(`/case/${await fileCase(d.fixture)}?desk=${sessionId}`))}
        >
          {busy === d.fixture ? "Filing…" : "File it"}
        </button>
      )}
    </li>
  );

  return (
    <div className="control">
      <header>
        <h1>The stress desk</h1>
        <p className="lede">Sanctioned ways to make the Department struggle. Each drill runs the real workflow on your own desk.</p>
        <ConnectionLine onlyFaults />
        <p className="mono">
          {casesLeft} case filings and {drillsLeft} drills left on this desk · lamp {lamp.state} v{lamp.version}
        </p>
        <ApplyButton fresh to="control">
          Open a fresh desk
        </ApplyButton>
        {fresh && !cases.length && !drills.data?.length ? (
          <p className="opened" role="status">
            <strong>Fresh desk opened.</strong> Your lamp is on again, and nothing has been filed here yet.
          </p>
        ) : null}
        {problem ? <p role="alert" className="problem">{problem}</p> : null}
      </header>

      <section aria-labelledby="headline-drills">
        <h2 id="headline-drills">Three ways to upset the Department</h2>
        <ul className="drills headline">
          {caseTile(JAM)}
          <li className="paper">
            <span className="mono">Concurrency keys</span>
            <h3>Two applications, one lamp</h3>
            <p className="todo">File both, then countersign both.</p>
            <p>The lever takes one at a time. One switches the lamp off; the other is told it was too late.</p>
            {rivals.length === 2 ? (
              <>
                {settled ? null : (
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={busy !== null || !atWindow}
                    onClick={() => run("both", () => countersignBoth(rivals.map((c) => c.id)))}
                  >
                    {busy === "both" ? "Signing…" : "Countersign both"}
                  </button>
                )}
                <p role="status">
                  {winner && loser ? (
                    <strong className="verdict">
                      {file(winner.id)} switched it off. {file(loser.id)} was superseded. Two valid applications, one switch-off.
                    </strong>
                  ) : (
                    <>
                      {rivals.map((c) => (
                        <span key={c.id}>
                          {file(c.id)} {STATUS_WORDS[c.status].label}.{" "}
                        </span>
                      ))}
                    </>
                  )}
                </p>
              </>
            ) : (
              (needs(2, true) ?? (
                <button
                  type="button"
                  className="button"
                  disabled={busy !== null}
                  onClick={() => run("pair", async () => {
                    await fileCase("slow-lever");
                    await fileCase("slow-lever");
                  })}
                >
                  {busy === "pair" ? "Filing both…" : "File both"}
                </button>
              ))
            )}
          </li>
          {caseTile(SECOND_THOUGHTS)}
        </ul>
      </section>

      <section aria-labelledby="cases-drills">
        <h2 id="cases-drills">Other difficult cases</h2>
        <ul className="drills">{CASE_DRILLS.map(caseTile)}</ul>
      </section>

      <section aria-labelledby="lab-drills">
        <h2 id="lab-drills">Queue and clerk drills</h2>
        <ul className="drills">
          {LAB_DRILLS.map((d) => (
            <li key={d.kind} className="paper">
              <span className="mono">{d.shows}</span>
              <h3>{d.title}</h3>
              <p>{d.expect}</p>
              <button
                type="button"
                className="button"
                disabled={busy !== null || drillsLeft < 1}
                onClick={() => run(d.kind, async () => void (await api("/api/stress", { sessionId, kind: d.kind })))}
              >
                {busy === d.kind ? "Running…" : "Run drill"}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {cases.length ? (
        <section className="cases" aria-labelledby="filed-title">
          <h2 id="filed-title">Filed from this desk</h2>
          <ul>
            {cases.map((c) => (
              <li key={c.id}>
                <Link href={`/case/${c.id}?desk=${sessionId}`}>
                  <span className="mono">{caseNumber(c.id)}</span>
                  <span className="pill" data-tone={STATUS_WORDS[c.status].tone}>{STATUS_WORDS[c.status].label}</span>
                  <span className="hint">{c.fixtures.join(", ") || "standard"}</span>
                </Link>
                <button
                  type="button"
                  className="button button-small"
                  disabled={busy !== null || drillsLeft < 1}
                  onClick={() => run(`replay-${c.id}`, async () => void (await api("/api/stress", { sessionId, kind: "replay-filing", requestId: c.id })))}
                >
                  File the same form twice more
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {drills.data?.length ? (
        <section aria-labelledby="results-title" aria-live="polite">
          <h2 id="results-title">Drill results</h2>
          {drills.data.map((d) => (
            <DrillResult key={d.id} drill={d} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
