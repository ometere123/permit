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
  retry: { folder: "02-native-retry", titles: ["The stamp press jams once"] },
  invalid: { folder: "03-permanent-rejection", titles: ["A form that should never have been filed"] },
  expiry: { folder: "04-approval-expired", titles: ["Nobody countersigned in time"] },
  cancel: { folder: "05-cancelled", titles: ["Withdrawn during the cooling-off"] },
  duplicate: { folder: "06-duplicate-events", titles: ["Filed once, delivered three times"] },
  compete: { folder: "07-competing-requests", titles: ["Two applications, one lamp: the first", "Two applications, one lamp: the second"] },
  "lost-department": { folder: "08-department-recalled", titles: ["A department misplaces its homework"] },
  "absent-department": { folder: "09-department-absent", titles: ["A department never turns up"] },
};

const run = JSON.parse(readFileSync(`${from}/scenarios.json`, "utf8")) as { summary: unknown; results: Record<string, { cases: string[] }> };
const get = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${base}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} for ${path}`);
  return (await res.json()) as T;
};
const json = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const status = await get<{ revision: string | null; connection: string }>("/api/status");
const key = await get<{ publicKey: JsonWebKey; keyId: string }>("/api/receipt-key");
const index: Record<string, unknown>[] = [];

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

  // Drills belong to no case, so Inngest is asked about their runs directly.
  const drills = JSON.parse(readFileSync(`${from}/drills/scenarios.json`, "utf8")) as { results: Record<string, { notes: { marks?: { label: string; runId: string }[] } }> };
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
  json(`${from}/drills/native-runs.json`, runs);
  console.log(`${runs.filter((r) => !r.unavailable).length}/${runs.length} drill runs confirmed by Inngest`);
}
if (index.some((c) => !c.receiptValid)) process.exit(1);
