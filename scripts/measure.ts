/**
 * Turns a saved scenario run into measurements with denominators, next to the
 * honest baseline: an ordinary switch is one conditional write.
 *
 *   npm run measure -- evidence/local
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const dir = process.argv[2] ?? "evidence/local";
const run = JSON.parse(readFileSync(`${dir}/scenarios.json`, "utf8")) as {
  summary: { target: string; ranAt: string; scenarios: number; passed: number; checks: number; checksPassed: number };
  results: Record<string, { ms: number; notes?: Record<string, unknown>; checks: Array<{ name: string; observed: unknown }> }>;
};

const observed = <T>(scenario: string, check: string) =>
  run.results[scenario]?.checks.find((c) => c.name === check)?.observed as T | undefined;

const TRIALS = 1000;
function baseline() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE lamp (id INTEGER PRIMARY KEY, state TEXT, version INTEGER)");
  const insert = db.prepare("INSERT INTO lamp VALUES (?, 'ON', 1)");
  for (let i = 0; i < TRIALS; i++) insert.run(i);
  const off = db.prepare("UPDATE lamp SET state = 'OFF', version = 2 WHERE id = ? AND state = 'ON' AND version = 1");
  const started = performance.now();
  let writes = 0;
  for (let i = 0; i < TRIALS; i++) writes += Number(off.run(i).changes);
  return { trials: TRIALS, writes, meanMs: (performance.now() - started) / TRIALS, runs: 0, workflowSteps: 0 };
}

const nativeRuns = (observed<string[]>("success", "native runs filed with step traces") ?? []).map((line) => {
  const [functionId, status, spans] = line.split(":");
  return { functionId: functionId!, status: status!, spans: Number(spans?.split(" ")[0] ?? 0) };
});
const steps = nativeRuns.reduce((sum, r) => sum + r.spans, 0);

const measurements = {
  source: { ...run.summary, file: `${dir}/scenarios.json` },
  ordinarySwitch: baseline(),
  permit: {
    filingToDarkSeconds: run.results.success?.notes?.seconds,
    scenarioWallClockMs: run.results.success?.ms,
    runsFiled: nativeRuns.length,
    stepSpansFiled: steps,
    note: "Filing to dark includes a scripted countersignature. The scenario clock also waits for traces to be filed. Run and span counts exclude the Records Office run that does the filing.",
  },
  controls: {
    debounce: { editsSent: 6, previewRuns: observed("debounce", "six edits, one preview run") },
    throttle: { limit: "1 start per 3s", gapsMs: observed("priority", "starts were throttled (no two within 2s)") },
    priority: { routineSentFirst: 5, urgentSentLast: 1, startOrder: observed("priority", "urgent filed last but not served last") },
    batching: { eventsSent: 12, maxSize: 5, batchSizes: observed("batch", "no batch above five") },
  },
};

writeFileSync(`${dir}/measurements.json`, `${JSON.stringify(measurements, null, 2)}\n`);
console.log(JSON.stringify(measurements, null, 2));
