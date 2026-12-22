/**
 * Runs the PRD's scenarios against a deployed (or local) PERMIT and records what
 * was observed.
 *
 *   npm run scenarios -- --base http://localhost:3000 [--only success,retry] [--out evidence/local]
 *
 * PERMIT_OPERATOR_KEY, when set, keeps test traffic out of the public allowance.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { CaseView, DrillView } from "../shared/contract";
import { TERMINAL_STATUSES } from "../shared/domain";
import { verifyReceipt } from "../shared/receipt";
import { Guest, type Target } from "./lib/guest";

const { values } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3000" },
    only: { type: "string" },
    out: { type: "string" },
  },
});
const target: Target = {
  base: values.base!.replace(/\/$/, ""),
  operatorKey: process.env.PERMIT_OPERATOR_KEY,
  bypass: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
};

type Check = { name: string; passed: boolean; observed: unknown };
type Outcome = { checks: Check[]; cases: string[]; notes: Record<string, unknown> };

const finished = (v: CaseView) => (TERMINAL_STATUSES as readonly string[]).includes(v.status);
const steps = (v: CaseView, stepId: string, status = "ok") => v.journal.filter((j) => j.stepId === stepId && j.status === status);

function recorder() {
  const outcome: Outcome = { checks: [], cases: [], notes: {} };
  return {
    outcome,
    check(name: string, passed: boolean, observed: unknown) {
      outcome.checks.push({ name, passed, observed });
    },
    async open() {
      return Guest.open(target);
    },
    async file(guest: Guest, options: Parameters<Guest["file"]>[0] = {}) {
      const id = await guest.file(options);
      outcome.cases.push(id);
      return id;
    },
  };
}
type Recorder = ReturnType<typeof recorder>;

/** The native runs a drill left behind, so each observation can be looked up. */
const marks = (drill: DrillView) => drill.marks.map(({ label, functionId, runId, startedAt, detail }) => ({ label, functionId, runId, startedAt, detail }));

async function ready(r: Recorder, reason = "I would like to sleep, please.") {
  const guest = await r.open();
  await guest.write(reason);
  return guest;
}

export const SCENARIOS: Record<string, (r: Recorder) => Promise<void>> = {
  async success(r) {
    const guest = await ready(r);
    r.check("lamp starts ON", (await guest.desk()).lamp.state === "ON", (await guest.desk()).lamp);
    const id = await r.file(guest);
    await guest.countersign(id);
    const before = await guest.view(id);
    r.check("lamp still ON after countersignature", before.lamp.state === "ON", before.lamp);
    const done = await guest.until(id, finished, "completion");
    r.check("case COMPLETED", done.status === "COMPLETED", done.status);
    r.check("lamp OFF at version 2", done.lamp.state === "OFF" && done.lamp.version === 2, done.lamp);
    r.check("exactly one effect", done.effect?.beforeVersion === 1 && done.effect.afterVersion === 2, done.effect);
    r.check("four departments passed", done.departments.filter((d) => d.outcome === "PASSED").length === 4, done.departments.map((d) => `${d.dept}:${d.outcome}`));
    r.check("every attestation reconciled in a batch", done.departments.every((d) => d.batchId), done.batches);
    r.check("notice scored", done.notice?.verdict !== undefined, done.notice && { variant: done.notice.variant, accuracy: done.notice.verdict.accuracy });
    const sealed = await guest.until(id, (v) => v.receiptSealed && v.nativeRuns.length >= 6 && v.nativeRuns.every((n) => n.spans.length > 0), "the records office and its traces", 240);
    r.check("native runs filed with step traces", sealed.nativeRuns.length >= 6 && sealed.nativeRuns.every((n) => n.spans.length > 0), sealed.nativeRuns.map((n) => `${n.functionId}:${n.status}:${n.spans.length} spans`));
    const receipt = await guest.receipt(id);
    const key = await guest.expect<{ publicKey: JsonWebKey }>(200, "GET", "/api/receipt-key");
    r.check("receipt verifies", (await verifyReceipt(receipt, key.publicKey, { requestId: id })).valid, receipt.digest);
    const forged = structuredClone(receipt);
    (forged.receipt as { status: string }).status = "REJECTED";
    r.check("tampered receipt fails", !(await verifyReceipt(forged, key.publicKey)).valid, "status altered");
    r.outcome.notes.primitivesObservedOnThisCase = sealed.primitives.filter((p) => p.observed).map((p) => p.id);
    r.outcome.notes.seconds = (done.completedAt! - done.createdAt) / 1000;
    await guest.expect(200, "POST", `/api/requests/${id}/feedback`, { sessionId: guest.sessionId, liked: true });
    r.check("reader feedback recorded once", (await guest.call("POST", `/api/requests/${id}/feedback`, { sessionId: guest.sessionId, liked: true })).status === 409, "second vote refused");
  },

  async retry(r) {
    const guest = await ready(r);
    const id = await r.file(guest, { fixtures: ["stamp-outage"] });
    const view = await guest.until(id, (v) => steps(v, "press-stamp-ledger").length === 1, "the retried step", 90);
    r.check("press failed once", steps(view, "press-stamp-ledger", "failed").length === 1, steps(view, "press-stamp-ledger", "failed"));
    r.check("then succeeded on a later attempt", steps(view, "press-stamp-ledger")[0]!.attempt > steps(view, "press-stamp-ledger", "failed")[0]!.attempt, steps(view, "press-stamp-ledger"));
    r.check("earlier step not re-run", steps(view, "stamp-case-file").length === 1 && steps(view, "record-application").length === 1, "one journal entry each");
    r.check("two stamps, no duplicate", (steps(view, "press-stamp-ledger")[0]!.detail as { stampsOnFile: number }).stampsOnFile === 2, steps(view, "press-stamp-ledger")[0]!.detail);

    // Recovery is only shown if the case then goes all the way.
    await guest.countersign(id);
    const done = await guest.until(id, finished, "completion", 150);
    r.check("the case then completed", done.status === "COMPLETED", done.status);
    r.check("exactly one OFF transition", done.lamp.state === "OFF" && done.lamp.version === 2 && done.effect?.beforeVersion === 1 && done.effect.afterVersion === 2, { lamp: done.lamp, effect: done.effect });
    const once = Object.fromEntries(["record-application", "stamp-case-file", "press-stamp-ledger"].map((s) => [s, steps(done, s).length]));
    r.check("no completed step ran again", Object.values(once).every((n) => n === 1), once);
    const filed = await guest.until(id, (v) => v.receiptSealed && v.nativeRuns.length >= 6 && v.nativeRuns.every((n) => n.spans.length > 0), "the records office and its traces", 240);
    const main = filed.nativeRuns.find((n) => n.functionId === "process-case");
    r.check("Inngest reports the retried run completed", main?.status === "COMPLETED", { runId: main?.runId, status: main?.status });
  },

  async invalid(r) {
    const guest = await r.open();
    await guest.write("placeholder");
    const id = await r.file(guest, { fixtures: ["invalid-form"] });
    const view = await guest.until(id, finished, "rejection");
    await new Promise((res) => setTimeout(res, 6000));
    const later = await guest.view(id);
    r.check("case REJECTED", view.status === "REJECTED", view.statusReason);
    r.check("validation failed exactly once (no retries)", steps(later, "record-application", "failed").length === 1, steps(later, "record-application", "failed"));
    r.check("no later steps", later.journal.every((j) => j.stepId !== "stamp-case-file"), later.journal.map((j) => j.stepId));
    r.check("lamp ON", later.lamp.state === "ON", later.lamp);
  },

  async "already-off"(r) {
    const guest = await ready(r);
    const id = await r.file(guest, { fixtures: ["already-off"] });
    const view = await guest.until(id, finished, "rejection");
    r.check("case REJECTED", view.status === "REJECTED", view.statusReason);
    r.check("no effect", view.effect === null, view.effect);
  },

  async "wrong-approval"(r) {
    const guest = await ready(r);
    const id = await r.file(guest);
    await guest.until(id, (v) => v.approval.nonce !== null, "the window");
    const res = await guest.call("POST", `/api/requests/${id}/approve`, { sessionId: guest.sessionId, nonce: "0".repeat(32) });
    r.check("wrong code refused", res.status === 409, res);
    await new Promise((s) => setTimeout(s, 3000));
    const view = await guest.view(id);
    r.check("still waiting, lamp ON", view.status === "WAITING_APPROVAL" && view.lamp.state === "ON", view.status);
    const stranger = await r.open();
    const peek = await stranger.call("GET", `/api/requests/${id}?desk=${stranger.sessionId}`);
    r.check("another desk cannot read the case", peek.status === 404, peek.status);
    const nonce = view.approval.nonce!;
    const forged = await stranger.call("POST", `/api/requests/${id}/approve`, { sessionId: stranger.sessionId, nonce });
    r.check("another desk cannot countersign even with the code", forged.status === 404, forged.status);
    const impersonated = await stranger.call("GET", `/api/requests/${id}?desk=${guest.sessionId}`);
    r.check("another desk's token is refused", impersonated.status === 401 || impersonated.status === 403, impersonated.status);
    await guest.withdraw(id);
  },

  async expiry(r) {
    const guest = await ready(r);
    const id = await r.file(guest, { fixtures: ["short-window"] });
    const view = await guest.until(id, finished, "expiry", 90);
    r.check("case EXPIRED", view.status === "EXPIRED", view.statusReason);
    r.check("lamp ON, no effect", view.lamp.state === "ON" && !view.effect, view.lamp);
    const late = await guest.call("POST", `/api/requests/${id}/approve`, { sessionId: guest.sessionId, nonce: "a".repeat(32) });
    r.check("late countersignature refused", late.status === 409, late.status);
  },

  async cancel(r) {
    const guest = await ready(r);
    const id = await r.file(guest, { fixtures: ["long-cooling"] });
    await guest.countersign(id);
    await guest.until(id, (v) => v.status === "COOLDOWN", "cooling off");
    const result = await guest.withdraw(id);
    r.check("withdrawn during the sleep", result.cancelled, result);
    const view = await guest.until(id, (v) => steps(v, "cancellation-observed").length > 0 && v.nativeRuns.length > 0, "Inngest to confirm", 180);
    r.check("Inngest reported the run cancelled", view.nativeRuns.some((n) => n.functionId === "process-case" && /cancel/i.test(n.status)), view.nativeRuns.map((n) => `${n.functionId}:${n.status}`));
    r.check("never woke up to pull the lever", steps(view, "after-cooling-off").length === 0 && !view.effect && view.lamp.state === "ON", view.lamp);
    const again = await guest.withdraw(id);
    r.check("withdrawing twice is harmless", again.status === "CANCELED", again);
  },

  async duplicate(r) {
    const guest = await ready(r);
    const id = await r.file(guest);
    await guest.until(id, (v) => v.approval.nonce !== null, "the window");
    await guest.drill("replay-filing", id);
    await new Promise((s) => setTimeout(s, 4000));
    const nonce = await guest.countersign(id);
    await guest.call("POST", `/api/requests/${id}/approve`, { sessionId: guest.sessionId, nonce });
    const done = await guest.until(id, finished, "completion");
    const runs = new Set(done.journal.filter((j) => j.functionId === "process-case").map((j) => j.runId));
    r.check("one case run despite two replays", runs.size === 1, [...runs]);
    r.check("one effect", done.status === "COMPLETED" && done.lamp.version === 2, done.lamp);
  },

  async concurrent(r) {
    const guest = await ready(r);
    const body = (key: string) => ({ sessionId: guest.sessionId, revision: guest.revision, key });
    const burst = (keys: string[]) => Promise.all(keys.map((key) => guest.call("POST", "/api/requests", body(key))));

    const same = await burst(Array.from({ length: 10 }, () => "one-and-the-same-click"));
    const sameIds = new Set(same.map((res) => res.body.requestId));
    r.check("ten copies of one submission open one case", sameIds.size === 1 && same.filter((res) => res.status === 201).length === 1, same.map((res) => res.status));

    const distinct = await burst(Array.from({ length: 10 }, (_, i) => `separate-click-${i}-${guest.sessionId.slice(-6)}`));
    r.check("ten different submissions cannot pass the desk limit of three", distinct.filter((res) => res.status === 201).length === 2, distinct.map((res) => res.status));
    const desk = await guest.desk();
    r.check("the desk holds exactly three cases", desk.cases.length === 3 && desk.casesLeft === 0, { cases: desk.cases.length });
    r.outcome.cases.push(...desk.cases.map((c) => c.id));
    // Withdraw them so the burst costs as little as possible.
    for (const c of desk.cases) await guest.withdraw(c.id);
  },

  async compete(r) {
    const guest = await ready(r);
    const first = await r.file(guest, { fixtures: ["slow-lever"] });
    const second = await r.file(guest, { fixtures: ["slow-lever"] });
    // Sign both together, as the stress desk does, so they travel side by side.
    await Promise.all([first, second].map((id) => guest.until(id, (v) => v.approval.nonce !== null, "both windows", 90)));
    await Promise.all([guest.countersign(first), guest.countersign(second)]);
    const a = await guest.until(first, finished, "first case", 150);
    const b = await guest.until(second, finished, "second case", 150);
    const statuses = [a.status, b.status].sort();
    r.check("one completed, one superseded", statuses.join() === "COMPLETED,SUPERSEDED", statuses);
    r.check("lamp switched exactly once", a.lamp.version === 2 && [a.effect, b.effect].filter(Boolean).length === 1, a.lamp);
    const pulls = [a, b].flatMap((v) => steps(v, "throw-the-lever")).map((j) => j.detail as { startedAt: number; endedAt: number });
    if (pulls.length === 2) {
      pulls.sort((x, y) => x.startedAt - y.startedAt);
      r.check("lever pulls did not overlap", pulls[1]!.startedAt >= pulls[0]!.endedAt, pulls);
    } else {
      r.check("lever pulls did not overlap", false, pulls);
    }
    // The key only does something if the second run had to wait, so show that it did.
    const filed = await Promise.all(
      [first, second].map((id) => guest.until(id, (v) => v.nativeRuns.some((n) => n.functionId === "pull-lever"), "the lever run on file", 180)),
    );
    const levers = filed.map((v) => v.nativeRuns.find((n) => n.functionId === "pull-lever")!).sort((x, y) => (x.startedAt ?? "").localeCompare(y.startedAt ?? ""));
    const queuedAt = Math.max(...levers.map((l) => Date.parse(l.queuedAt!)));
    r.check("the second lever run was queued while the first lever was in motion", pulls.length === 2 && queuedAt < pulls[0]!.endedAt, {
      secondQueuedAt: queuedAt,
      firstPull: pulls[0],
      secondPull: pulls[1],
    });
    r.outcome.notes.secondLeverWaitedMs = pulls.length === 2 ? pulls[1]!.startedAt - queuedAt : null;
  },

  async "lost-department"(r) {
    const guest = await ready(r);
    const id = await r.file(guest, { fixtures: ["lost-department"] });
    await guest.countersign(id);
    const done = await guest.until(id, finished, "completion", 150);
    r.check("missing department recalled", steps(done, "recall-missing-departments").length === 1, steps(done, "recall-missing-departments"));
    r.check("then completed", done.status === "COMPLETED", done.status);
  },

  async "absent-department"(r) {
    const guest = await ready(r);
    const id = await r.file(guest, { fixtures: ["absent-department"] });
    await guest.countersign(id);
    const done = await guest.until(id, finished, "blocking", 150);
    r.check("case BLOCKED", done.status === "BLOCKED", done.statusReason);
    r.check("lamp ON", done.lamp.state === "ON" && !done.effect, done.lamp);
    r.check("energy never filed", !done.departments.some((d) => d.dept === "energy"), done.departments.map((d) => d.dept));
  },

  async debounce(r) {
    const guest = await r.open();
    const drillId = await guest.drill("debounce-burst");
    await guest.drillResult(drillId, (d) => d.marks.length >= 1, 30);
    await new Promise((s) => setTimeout(s, 4000));
    const drill = await guest.drillResult(drillId, () => true);
    r.check("six edits, one preview run", drill.marks.length === 1, drill.marks.length);
    r.check("it read the latest revision", drill.marks[0]!.detail.revision === 6, drill.marks[0]!.detail);
    r.outcome.notes.marks = marks(drill);
  },

  async priority(r) {
    const guest = await r.open();
    const drillId = await guest.drill("queue-priority");
    const drill = await guest.drillResult(drillId, (d) => d.marks.length === 6, 90);
    const order = [...drill.marks].sort((a, b) => a.startedAt - b.startedAt).map((m) => m.label);
    const position = order.indexOf("urgent-6") + 1;
    r.check("urgent filed last but not served last", position <= 3, order);
    const gaps = drill.marks.map((m) => m.startedAt).sort((a, b) => a - b).map((t, i, all) => (i ? t - all[i - 1]! : null)).slice(1);
    r.check("starts were throttled (no two within 2s)", gaps.every((g) => g! >= 2000), gaps);
    r.outcome.notes.startOrder = order;
    r.outcome.notes.gapsMs = gaps;
    r.outcome.notes.marks = marks(drill);
  },

  async batch(r) {
    const guest = await r.open();
    const drillId = await guest.drill("batch-flood");
    const drill = await guest.drillResult(drillId, (d) => d.marks.length === 12, 60);
    r.check("all twelve stamps recorded", drill.marks.length === 12, drill.marks.length);
    r.check("no batch above five", drill.batches.every((b) => b.eventCount <= 5), drill.batches.map((b) => b.eventCount));
    r.check("fewer batch runs than events", drill.batches.length < 12, drill.batches.length);
    r.outcome.notes.batchSizes = drill.batches.map((b) => b.eventCount);
    r.outcome.notes.marks = marks(drill);
    r.outcome.notes.batches = drill.batches;
  },

  async bench(r) {
    const guest = await r.open();
    const drillId = await guest.drill("notice-bench");
    const drill = await guest.drillResult(drillId, (d) => d.marks.length === 12, 90);
    const by = (variant: string) => {
      const marks = drill.marks.filter((m) => m.detail.variant === variant);
      return {
        cases: marks.length,
        meanAccuracy: marks.reduce((sum, m) => sum + (m.detail.accuracy as number), 0) / marks.length,
        fitsLedger: marks.filter((m) => m.detail.fitsLedger === 1).length,
      };
    };
    r.check("both writers ran all six declared cases", by("gazette").cases === 6 && by("telegram").cases === 6, { gazette: by("gazette"), telegram: by("telegram") });
    r.outcome.notes.gazette = by("gazette");
    r.outcome.notes.telegram = by("telegram");
    r.outcome.notes.marks = marks(drill);
  },
};

const names = values.only ? values.only.split(",") : Object.keys(SCENARIOS);
const results: Record<string, Outcome & { passed: boolean; error?: string; ms: number }> = {};
for (const name of names) {
  const r = recorder();
  const started = Date.now();
  let error: string | undefined;
  try {
    await SCENARIOS[name]!(r);
  } catch (e) {
    error = (e as Error).message;
  }
  const passed = !error && r.outcome.checks.every((c) => c.passed);
  results[name] = { ...r.outcome, passed, error, ms: Date.now() - started };
  console.log(`${passed ? "PASS" : "FAIL"} ${name} (${Math.round((Date.now() - started) / 1000)}s)${error ? ` — ${error}` : ""}`);
  for (const c of r.outcome.checks.filter((c) => !c.passed)) console.log(`     ✗ ${c.name}: ${JSON.stringify(c.observed).slice(0, 600)}`);
  // Saved as it goes, so an interrupted run still says how far it got.
  save();
}
const summary = save();
console.log(JSON.stringify(summary));
process.exit(summary.passed === summary.scenarios && summary.scenarios === names.length ? 0 : 1);

function save() {
  const all = Object.values(results);
  const summary = { target: target.base, ranAt: new Date().toISOString(), planned: names.length, scenarios: all.length, passed: all.filter((r) => r.passed).length, checks: all.flatMap((r) => r.checks).length, checksPassed: all.flatMap((r) => r.checks).filter((c) => c.passed).length };
  if (values.out) {
    mkdirSync(values.out, { recursive: true });
    writeFileSync(`${values.out}/scenarios.json`, `${JSON.stringify({ summary, results }, null, 2)}\n`);
  }
  return summary;
}
