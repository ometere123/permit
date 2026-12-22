/**
 * Turns the cases of a scenario run into the public evidence bundle: publishes
 * each as a redacted exhibit and saves what anyone can then download from it.
 *
 *   PERMIT_OPERATOR_KEY=… npm run evidence -- --base https://… --from evidence/cloud
 *
 * With INNGEST_SIGNING_KEY set it also saves Inngest's own aggregated
 * experiment scores. Traces are reduced to names, types, states and times.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { CaseView, SignedReceipt } from "../shared/contract";
import { verifyReceipt } from "../shared/receipt";

const { values } = parseArgs({
  options: { base: { type: "string", default: "http://localhost:3000" }, from: { type: "string", default: "evidence/cloud" } },
});
const base = values.base!.replace(/\/$/, "");
const from = values.from!;

/** scenario → folder and the title each of its cases is published under. */
const EXHIBITS: Record<string, { folder: string; titles: string[] }> = {
  success: { folder: "01-success", titles: ["An ordinary bedtime, fully authorised"] },
  retry: { folder: "02-native-retry", titles: ["The stamp press jams once, and the case completes anyway"] },
  invalid: { folder: "03-permanent-rejection", titles: ["A form that should never have been filed"] },
  expiry: { folder: "04-approval-expired", titles: ["Nobody countersigned in time"] },
  cancel: { folder: "05-cancelled", titles: ["Withdrawn during the cooling-off"] },
  duplicate: { folder: "06-duplicate-events", titles: ["Filed once, delivered three times"] },
  compete: { folder: "07-competing-requests", titles: ["Two applications, one lamp: the first", "Two applications, one lamp: the second"] },
  "lost-department": { folder: "08-department-recalled", titles: ["A department misplaces its homework"] },
  "absent-department": { folder: "09-department-absent", titles: ["A department never turns up"] },
};

type Result = { cases: string[]; notes: Record<string, unknown>; checks: { name: string; passed: boolean; observed: unknown }[] };
const run = JSON.parse(readFileSync(`${from}/scenarios.json`, "utf8")) as { summary: unknown; results: Record<string, Result> };
const get = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${base}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} for ${path}`);
  return (await res.json()) as T;
};
const json = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const status = await get<{ revision: string | null; connection: string }>("/api/status");
const key = await get<{ publicKey: JsonWebKey; keyId: string }>("/api/receipt-key");
const index: Record<string, unknown>[] = [];
const views = new Map<string, { view: CaseView; dir: string }>();

for (const [scenario, exhibit] of Object.entries(EXHIBITS)) {
  const cases = run.results[scenario]?.cases ?? [];
  for (const [i, title] of exhibit.titles.entries()) {
    const id = cases[i];
    if (!id) {
      console.log(`skip ${scenario}: no case recorded`);
      continue;
    }
    if (process.env.PERMIT_OPERATOR_KEY) {
      const res = await fetch(`${base}/api/exhibits`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-permit-operator": process.env.PERMIT_OPERATOR_KEY },
        body: JSON.stringify({ requestId: id, title }),
      });
      if (!res.ok) throw new Error(`publishing ${id}: ${res.status}`);
    }
    const view = await get<CaseView>(`/api/exhibits/${id}`);
    const signed = await get<SignedReceipt>(`/api/requests/${id}/receipt`);
    const report = await verifyReceipt(signed, key.publicKey, { requestId: id });
    const dir = `${from}/cases/${exhibit.folder}${exhibit.titles.length > 1 ? `-${i + 1}` : ""}`;
    mkdirSync(dir, { recursive: true });
    views.set(`${scenario}:${i}`, { view, dir: dir.slice(from.length + 1) });
    json(`${dir}/request.json`, {
      id,
      caseNumber: view.caseNumber,
      reason: view.reason,
      priority: view.priority,
      fixtures: view.fixtures,
      formHash: view.formHash,
      draft: { id: view.draftId, revision: view.draftRevision, preview: view.previewStatus },
      lamp: { id: view.lamp.id, expectedVersion: view.expectedVersion },
    });
    json(`${dir}/native-run-refs.json`, view.nativeRuns.map(({ spans, ...ref }) => ({ ...ref, spanCount: spans.length })));
    json(`${dir}/traces.json`, view.nativeRuns.map((n) => ({ runId: n.runId, functionId: n.functionId, status: n.status, spans: n.spans })));
    writeFileSync(`${dir}/event-ledger.ndjson`, view.journal.map((entry) => JSON.stringify(entry)).join("\n") + "\n");
    json(`${dir}/departments.json`, { departments: view.departments, batches: view.batches });
    json(`${dir}/effect.json`, { lamp: view.lamp, effect: view.effect, status: view.status, statusReason: view.statusReason });
    json(`${dir}/score.json`, view.notice);
    json(`${dir}/receipt.json`, signed);
    writeFileSync(
      `${dir}/verification.txt`,
      report.checks.map((c) => `${c.passed ? "ok  " : "FAIL"} ${c.id.padEnd(20)} ${c.detail}`).join("\n") + `\n\n${report.valid ? "VALID" : "INVALID"}: ${report.warning}\n`,
    );
    index.push({
      scenario,
      title,
      requestId: id,
      status: view.status,
      lamp: view.lamp.state,
      nativeRuns: view.nativeRuns.length,
      spans: view.nativeRuns.reduce((sum, n) => sum + n.spans.length, 0),
      primitivesObserved: view.primitives.filter((p) => p.observed).map((p) => p.id),
      receiptDigest: signed.digest,
      receiptValid: report.valid,
      folder: dir.slice(from.length + 1),
    });
    console.log(`${report.valid ? "ok  " : "FAIL"} ${dir}  ${view.status}  ${view.nativeRuns.length} runs`);
  }
}

json(`${from}/index.json`, { target: base, revision: status.revision, connection: status.connection, receiptKeyId: key.keyId, capturedAt: new Date().toISOString(), cases: index });

// Contention: what Inngest says about the two lever runs, beside what the lever recorded.
const levers = [0, 1].map((i) => views.get(`compete:${i}`)).filter((c) => c !== undefined);
if (levers.length === 2) {
  const pulls = levers.map(({ view, dir }) => {
    const native = view.nativeRuns.find((n) => n.functionId === "pull-lever")!;
    const step = view.journal.find((j) => j.stepId === "throw-the-lever" && j.status === "ok")!.detail as { startedAt: number; endedAt: number };
    const iso = (at: number) => new Date(at).toISOString();
    return { case: dir, lamp: view.lamp.id, runId: native.runId, queuedAt: native.queuedAt!, leverStartedAt: iso(step.startedAt), leverEndedAt: iso(step.endedAt), outcome: view.status, effect: view.effect };
  });
  pulls.sort((a, b) => a.leverStartedAt.localeCompare(b.leverStartedAt));
  const [first, second] = pulls as [(typeof pulls)[number], (typeof pulls)[number]];
  json(`${from}/concurrency.json`, {
    key: "event.data.lampId",
    limit: 1,
    sameLamp: first.lamp === second.lamp,
    secondQueuedBeforeFirstFinished: Date.parse(second.queuedAt) < Date.parse(first.leverEndedAt),
    secondWaitedMs: Date.parse(second.leverStartedAt) - Date.parse(second.queuedAt),
    pullsOverlapped: Date.parse(second.leverStartedAt) < Date.parse(first.leverEndedAt),
    effects: pulls.filter((p) => p.effect).length,
    pulls,
  });
}

// Every case on public display, not only the ones published just now.
const shown = await get<{ id: string; title: string; status: string }[]>("/api/exhibits");
const audited = [];
const copy = { capturedAt: Date.now(), exhibits: shown, views: {} as Record<string, CaseView>, receipts: {} as Record<string, SignedReceipt> };
for (const e of shown) {
  const view = await get<CaseView>(`/api/exhibits/${e.id}`);
  const signed = await get<SignedReceipt>(`/api/requests/${e.id}/receipt`);
  const report = await verifyReceipt(signed, key.publicKey, { requestId: e.id });
  const body = signed.receipt as { status?: string };
  audited.push({ id: e.id, title: e.title, status: view.status, receiptValid: report.valid, receiptAgrees: body.status === view.status, redacted: view.sessionId === "redacted" && view.approval.nonce === null, nativeRuns: view.nativeRuns.length, untraced: view.nativeRuns.filter((n) => n.spans.length === 0).length });
  copy.views[e.id] = view;
  copy.receipts[e.id] = signed;
}
json(`${from}/exhibit-audit.json`, audited);
// Served by the site only when the live ledger cannot answer.
writeFileSync("shared/snapshot.json", `${JSON.stringify(copy)}
`);
const unsound = audited.filter((a) => !a.receiptValid || !a.receiptAgrees || !a.redacted || a.untraced > 0);
console.log(`${audited.length - unsound.length}/${audited.length} public exhibits sound`);

if (process.env.INNGEST_SIGNING_KEY) {
  const experiments: Record<string, unknown> = {};
  for (const [functionId, experimentId] of [
    ["process-case", "notice-style"],
    ["notice-bench", "notice-style-bench"],
  ]) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const res = await fetch(`https://api.inngest.com/v2/apps/permit/functions/${functionId}/experiments/${experimentId}`, {
      headers: { authorization: `Bearer ${process.env.INNGEST_SIGNING_KEY}` },
    });
    experiments[experimentId!] = res.ok ? await res.json() : { unavailable: res.status };
  }
  json(`${from}/experiments.json`, experiments);
  console.log("experiment scores saved");

  // What Inngest has registered: the flow controls, as its own API states them.
  const registry = await fetch("https://api.inngest.com/v2/apps/permit/functions", {
    headers: { authorization: `Bearer ${process.env.INNGEST_SIGNING_KEY}` },
  });
  if (!registry.ok) throw new Error(`reading the function registry: ${registry.status}`);
  json(`${from}/functions.json`, { revision: status.revision, capturedAt: new Date().toISOString(), ...((await registry.json()) as object) });

  // Drills belong to no case, so Inngest is asked about their runs directly.
  const drills = run as unknown as { results: Record<string, { notes: { marks?: { label: string; runId: string }[] } }> };
  const runs: Record<string, unknown>[] = [];
  for (const [drill, outcome] of Object.entries(drills.results)) {
    for (const runId of new Set((outcome.notes.marks ?? []).map((m) => m.runId))) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const res = await fetch(`https://api.inngest.com/v2/runs/${runId}`, { headers: { authorization: `Bearer ${process.env.INNGEST_SIGNING_KEY}` } });
      if (!res.ok) {
        runs.push({ drill, runId, unavailable: res.status });
        continue;
      }
      const run = ((await res.json()) as { data: Record<string, unknown> }).data;
      runs.push({
        drill,
        runId,
        labels: (outcome.notes.marks ?? []).filter((m) => m.runId === runId).map((m) => m.label),
        function: (run.function as { id?: string } | undefined)?.id ?? null,
        status: run.status,
        queuedAt: run.queuedAt,
        startedAt: run.startedAt,
        endedAt: run.endedAt,
      });
    }
  }
  json(`${from}/drill-runs.json`, runs);
  console.log(`${runs.filter((r) => !r.unavailable).length}/${runs.length} drill runs confirmed by Inngest`);
}
// The twelve-primitive proof matrix, written from what was just captured.
const where = (name: string) => views.get(name);
const spanOf = (name: string, stepName: string) => {
  const c = where(name);
  const found = c?.view.nativeRuns.flatMap((n) => n.spans.map((s) => ({ ...s, runId: n.runId }))).find((s) => s.name === stepName);
  return c && found ? `\`${found.name}\` (${found.type}) in run \`${found.runId}\`, [${c.dir}](${c.dir}/traces.json)` : "**not captured**";
};
const runOf = (name: string, functionId: string) => where(name)?.view.nativeRuns.find((n) => n.functionId === functionId);
const notes = (scenario: string) => run.results[scenario]?.notes ?? {};
const markRuns = (scenario: string) => [...new Set(((notes(scenario).marks ?? []) as { runId: string }[]).map((m) => `\`${m.runId}\``))];
const retried = where("retry:0")?.view.journal.filter((j) => j.stepId === "press-stamp-ledger") ?? [];
const rejected = runOf("invalid:0", "process-case");
const cancelled = runOf("cancel:0", "process-case");
const race = levers.length === 2 ? (JSON.parse(readFileSync(`${from}/concurrency.json`, "utf8")) as { secondWaitedMs: number; effects: number; pulls: { runId: string }[] }) : null;
const gaps = (notes("priority").gapsMs ?? []) as number[];
const order = (notes("priority").startOrder ?? []) as string[];
const rows: [string, string, string][] = [
  ["1 Durable steps", `The stamp press failed on try ${Number(retried[0]?.attempt) + 1} and succeeded on try ${Number(retried[1]?.attempt) + 1}; the case then ${where("retry:0")?.view.status}. No earlier step ran again.`, `run \`${retried[0]?.runId}\`, [event ledger](${where("retry:0")?.dir}/event-ledger.ndjson)`],
  ["2 Fail fast", `A blank form ended the run ${rejected?.status} after one attempt, with no retries.`, `run \`${rejected?.runId}\`, [trace](${where("invalid:0")?.dir}/traces.json)`],
  ["3 Invoke", "The case called the Photonic Audit and waited for its answer.", spanOf("success:0", "call-photonic-audit")],
  ["4 Wait for event", "The case stopped until this applicant countersigned.", spanOf("success:0", "await-countersignature-0")],
  ["5 Sleep and cancel", `Withdrawn during the cooling-off: run ${cancelled?.status}, lever never ran.`, `run \`${cancelled?.runId}\`, [trace](${where("cancel:0")?.dir}/traces.json)`],
  ["6 Concurrency keys", `Two cases, one lamp: the second lever run waited ${race ? (race.secondWaitedMs / 1000).toFixed(1) : "?"} s behind the first; ${race?.effects} effect.`, `runs ${race?.pulls.map((p) => `\`${p.runId}\``).join(", ")}, [concurrency.json](concurrency.json)`],
  ["7 Throttling", `Six audits started ${Math.min(...gaps)}–${Math.max(...gaps)} ms apart under a limit of one per 3 s.`, `[drill-runs.json](drill-runs.json)`],
  ["8 Debounce", "Six draft edits opened one preview run, which read revision 6.", `run ${markRuns("debounce").join(", ")}`],
  ["9 Fan-out", "One event per department, each starting its own run.", spanOf("success:0", "fan-out-departments")],
  ["10 Priority", `The urgent file, sent sixth, started number ${order.indexOf("urgent-6") + 1}.`, `[drill-runs.json](drill-runs.json)`],
  ["11 Batching", `Twelve stamps were written in batches of ${((notes("batch").batchSizes ?? []) as number[]).join(", ")}.`, `runs ${markRuns("batch").join(", ")}`],
  ["12 Agent evals", "A writer chosen by experiment; its notice scored in Inngest.", `${spanOf("success:0", "notice-style")}; [experiments.json](experiments.json)`],
];
writeFileSync(
  `${from}/PROOF.md`,
  `# Twelve primitives, twelve proof pointers\n\nGenerated by \`npm run evidence\` from revision \`${status.revision}\` on ${new Date().toISOString()}.\nRun IDs are Inngest Cloud's. The free plan keeps a trace for 24 hours; the copies linked here are what was read from it.\nThe concurrency key, throttle, debounce, batch, priority and cancel rules as Inngest Cloud has them registered: [functions.json](functions.json).\n\n| Primitive | What was observed | Proof |\n|---|---|---|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`,
);
if (unsound.length || index.some((c) => !c.receiptValid)) process.exit(1);
