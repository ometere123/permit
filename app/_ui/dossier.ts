/**
 * What an inspector sees on pressing a seal. The configuration lines are copied
 * from the source; tests/unit/dossier.test.ts fails if one stops being true.
 */
import type { PrimitiveId } from "@/shared/primitives";

export type Dossier = {
  role: string;
  file: string;
  code: string[];
  fails: string;
  /** Whether an ordinary application shows it, or it takes a drill. */
  seen: "every" | "drill";
  provoke: string;
};

const FN = "src/inngest/functions/";

export const DOSSIERS: Record<PrimitiveId, Dossier> = {
  "durable-steps": {
    role: "Each stamp is a saved step. Jam the press and only the failed stamp runs again.",
    file: `${FN}process-case.ts`,
    code: ['await step.run("press-stamp-ledger", () =>', 'throw new RetryAfterError("The stamp press jammed (requested outage drill).", "2s");'],
    fails: "The step is retried. Steps already saved are not run again.",
    seen: "every",
    provoke: "On the stress desk, press “Jam the stamp press”.",
  },
  "fail-fast": {
    role: "A blank form or an already-dark lamp is refused for good, with no retries.",
    file: `${FN}process-case.ts`,
    code: ["if (!result.ok) throw new NonRetriableError(result.reason);"],
    fails: "This is the failure: one attempt, then the run ends. Nothing downstream happens.",
    seen: "drill",
    provoke: "On the stress desk, press “Submit a blank form”.",
  },
  invoke: {
    role: "The case calls the Photonic Audit, a separate function, and waits for its answer.",
    file: `${FN}process-case.ts`,
    code: ['await step.invoke("call-photonic-audit", {', "function: photonicAudit,"],
    fails: "The audit retries on its own. If it never answers within five minutes, the case fails and the lamp stays on.",
    seen: "every",
    provoke: "File any application.",
  },
  "wait-for-event": {
    role: "Nothing proceeds until your countersignature arrives, matched to this case and its one-time code.",
    file: `${FN}process-case.ts`,
    code: ["const approval = await step.waitForEvent(`await-countersignature-${index}`, {", "if: `async.data.requestId == '${requestId}' && async.data.nonceHash == '${window.nonceHash}'`,"],
    fails: "No signature before the window shuts: the case expires. A signature whose event is lost is still read from the ledger.",
    seen: "every",
    provoke: "File any application. To see it expire, press “Let the window shut” and do not sign.",
  },
  "sleep-and-cancel": {
    role: "A cooling-off period during which a withdrawal event stops the run outright.",
    file: `${FN}process-case.ts`,
    code: ['cancelOn: [{ event: caseCancelled, match: "data.requestId" }],', 'await step.sleepUntil("ceremonial-cooling-off", new Date(cooling.until));'],
    fails: "Withdraw while it sleeps and the run is cancelled. Should that event be lost, the lever still refuses.",
    seen: "every",
    provoke: "On the stress desk, press “Change your mind”, countersign, then withdraw.",
  },
  "concurrency-keys": {
    role: "The lever handles one case per lamp at a time. The database still decides the winner.",
    file: `${FN}pull-lever.ts`,
    code: ['concurrency: { key: "event.data.lampId", limit: 1 },'],
    fails: "The second case waits its turn, finds the lamp already off, and ends as superseded.",
    seen: "every",
    provoke: "On the stress desk, use “Two applications, one lamp” to make two cases collide.",
  },
  throttling: {
    role: "One photometer: audits start no faster than one every three seconds.",
    file: `${FN}photonic-audit.ts`,
    code: ['throttle: { limit: 1, period: "3s" },'],
    fails: "Extra audits are not dropped. They queue.",
    seen: "every",
    provoke: "On the stress desk, run “Jump the queue” and read the start times.",
  },
  debounce: {
    role: "The preview clerk ignores your typing until you have been quiet for two seconds.",
    file: `${FN}preview-clerk.ts`,
    code: ['debounce: { key: "event.data.draftId", period: "2s", timeout: "10s" },'],
    fails: "If the allowance has no room, the draft is saved and the clerk is simply not told.",
    seen: "every",
    provoke: "Type a reason on the desk, or run “Type furiously” on the stress desk.",
  },
  "fan-out": {
    role: "Four events, four department runs, and a case that cannot continue until all four have filed.",
    file: `${FN}process-case.ts`,
    code: ['"fan-out-departments",', "DEPARTMENTS.map((dept) => ({ ...departmentRequested.create({ requestId, dept, recall: false }), id: `dept:${requestId}:${dept}` })),"],
    fails: "A missing department is asked once more. One that never answers blocks the case.",
    seen: "every",
    provoke: "On the stress desk, press “Lose a department’s file”.",
  },
  priority: {
    role: "An urgent file overtakes routine files that are already waiting for the photometer.",
    file: `${FN}photonic-audit.ts`,
    code: ["priority: { run: \"event.data.priority == 'urgent' ? 600 : 0\" },"],
    fails: "With nothing queued there is nothing to overtake, so order only shows under load.",
    seen: "every",
    provoke: "Choose the urgent tray, or run “Jump the queue” to watch the sixth file start second.",
  },
  batching: {
    role: "Department stamps are written to the ledger in batches of up to five.",
    file: `${FN}stamp-ledger.ts`,
    code: ['batchEvents: { maxSize: 5, timeout: "3s" },'],
    fails: "A retried batch writes no stamp twice: each is inserted once.",
    seen: "every",
    provoke: "On the stress desk, run “Flood the stamp ledger”.",
  },
  "agent-evals": {
    role: "An experiment picks one of two notice writers; the notice is scored against the case facts.",
    file: `${FN}process-case.ts`,
    code: ['await group.experiment("notice-style", {', "select: experiment.weighted({ gazette: 50, telegram: 50 }),", 'await step.score("score-notice-accuracy", { name: "notice-accuracy", value: verdict.accuracy });'],
    fails: "A poor notice scores low and is recorded as such. The writers are templates, not a language model.",
    seen: "every",
    provoke: "Rate the notice on a finished case, or run “Examine both notice writers”.",
  },
};
