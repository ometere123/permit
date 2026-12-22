export const PRIMITIVES = [
  { id: "durable-steps", day: 1, name: "Durable steps", api: "step.run", department: "Intake counter", docs: "https://www.inngest.com/docs/durable-execution/primitives/step-run", source: "src/inngest/functions/process-case.ts" },
  { id: "fail-fast", day: 2, name: "Fail fast", api: "NonRetriableError", department: "Window of refusal", docs: "https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/inngest-errors", source: "src/inngest/functions/process-case.ts" },
  { id: "invoke", day: 3, name: "Invoke", api: "step.invoke", department: "Department of Photonic Audits", docs: "https://www.inngest.com/docs/durable-execution/primitives/step-invoke", source: "src/inngest/functions/photonic-audit.ts" },
  { id: "wait-for-event", day: 4, name: "Wait for event", api: "step.waitForEvent", department: "Countersignature window", docs: "https://www.inngest.com/docs/durable-execution/primitives/step-wait-for-event", source: "src/inngest/functions/process-case.ts" },
  { id: "sleep-and-cancel", day: 5, name: "Sleep and cancel", api: "step.sleepUntil + cancelOn", department: "Cooling-off bench", docs: "https://www.inngest.com/docs/durable-execution/guides-and-advanced/cancellation/events", source: "src/inngest/functions/process-case.ts" },
  { id: "concurrency-keys", day: 6, name: "Concurrency keys", api: "concurrency.key", department: "Lever room", docs: "https://www.inngest.com/docs/durable-execution/flow-control/concurrency", source: "src/inngest/functions/pull-lever.ts" },
  { id: "throttling", day: 7, name: "Throttling", api: "throttle", department: "Photometer (one at a time)", docs: "https://www.inngest.com/docs/durable-execution/flow-control/throttling", source: "src/inngest/functions/photonic-audit.ts" },
  { id: "debounce", day: 8, name: "Debounce", api: "debounce", department: "Preview clerk", docs: "https://www.inngest.com/docs/durable-execution/flow-control/debounce", source: "src/inngest/functions/preview-clerk.ts" },
  { id: "fan-out", day: 9, name: "Fan-out", api: "step.sendEvent", department: "Four departments", docs: "https://www.inngest.com/docs/durable-execution/primitives/step-send-event", source: "src/inngest/functions/department-office.ts" },
  { id: "priority", day: 10, name: "Priority", api: "priority.run", department: "Urgent tray", docs: "https://www.inngest.com/docs/durable-execution/flow-control/priority", source: "src/inngest/functions/photonic-audit.ts" },
  { id: "batching", day: 11, name: "Batching", api: "batchEvents", department: "Stamp ledger", docs: "https://www.inngest.com/docs/durable-execution/flow-control/batching", source: "src/inngest/functions/stamp-ledger.ts" },
  { id: "agent-evals", day: 12, name: "Agent evals", api: "group.experiment + step.score", department: "Notice press", docs: "https://www.inngest.com/docs/agent-evals/experiments", source: "src/inngest/functions/process-case.ts" },
] as const;

export type PrimitiveId = (typeof PRIMITIVES)[number]["id"];

export type JournalEntry = {
  seq: number;
  runId: string;
  functionId: string;
  stepId: string;
  attempt: number;
  status: "ok" | "failed";
  eventId: string | null;
  detail: Record<string, unknown> | null;
  observedAt: number;
};

export type PrimitiveProof = {
  id: PrimitiveId;
  observed: boolean;
  note: string;
  runIds: string[];
};

/**
 * Decides, from recorded executions only, which of the twelve a case exercised.
 * A primitive with no record is reported as not run, never assumed.
 */
export function provePrimitives(input: {
  journal: JournalEntry[];
  priority: string;
  previewRunId: string | null;
  batchRunIds: string[];
}): PrimitiveProof[] {
  const { journal, previewRunId, batchRunIds, priority } = input;
  const where = (test: (e: JournalEntry) => boolean) => journal.filter(test);
  const runs = (entries: JournalEntry[]) => [...new Set(entries.map((e) => e.runId))];
  const ok = (stepId: string) => where((e) => e.stepId === stepId && e.status === "ok");
  const startsWith = (prefix: string) => where((e) => e.stepId.startsWith(prefix) && e.status === "ok");

  const proof = (id: PrimitiveId, entries: JournalEntry[], note: string, idle: string): PrimitiveProof => ({
    id,
    observed: entries.length > 0,
    note: entries.length > 0 ? note : idle,
    runIds: runs(entries),
  });

  const retried = where((e) => e.status === "failed" && e.stepId === "press-stamp-ledger");
  const steps = ok("press-stamp-ledger");
  const rejected = where((e) => e.stepId === "record-application" && e.status === "failed");
  const approval = ok("accept-countersignature");
  const cooled = ok("after-cooling-off");
  const cancelled = ok("cancellation-observed");
  const attested = startsWith("attest-");
  const audit = ok("measure-the-glow");

  return [
    proof("durable-steps", steps,
      retried.length > 0
        ? `The stamp press failed ${retried.length} time(s) and was retried; earlier stamps were not repeated.`
        : "Each stamp ran as its own saved step.",
      "Not run: no stamp step was recorded."),
    proof("fail-fast", rejected, "The application was refused once, permanently, with no retries.", "Not run: the application was valid."),
    proof("invoke", audit, "The case called the Photonic Audit as a separate function and waited.", "Not run: the audit was never reached."),
    proof("wait-for-event", approval, "The case paused until this applicant's countersignature arrived.", "Not run: no countersignature was accepted."),
    proof("sleep-and-cancel", cancelled.length > 0 ? cancelled : cooled,
      cancelled.length > 0 ? "A matched cancellation event stopped the waiting run." : "The case slept through its cooling-off period. It could have been withdrawn.",
      "Not run: the cooling-off period was never completed or cancelled."),
    proof("concurrency-keys", ok("throw-the-lever"), "The lever function runs one case at a time per lamp.", "Not run: the case never reached the lever."),
    proof("throttling", audit, "The audit started through a throttle that spaces starts.", "Not run: the audit was never reached."),
    {
      id: "debounce",
      observed: previewRunId !== null,
      note: previewRunId !== null ? "The preview clerk waited for the typing to stop, then read only the latest draft." : "Not run: the preview was skipped.",
      runIds: previewRunId ? [previewRunId] : [],
    },
    proof("fan-out", attested, "One event per department started separate runs.", "Not run: the departments were never convened."),
    proof("priority", audit,
      priority === "urgent"
        ? "Queued in the urgent tray (priority factor applied). Order only shows when files are waiting."
        : "Queued with the routine priority factor. Order only shows when files are waiting.",
      "Not run: the audit was never reached."),
    {
      id: "batching",
      observed: batchRunIds.length > 0,
      note: batchRunIds.length > 0 ? `Department stamps were written to the ledger in ${batchRunIds.length} batch(es).` : "Not run: no stamps were batched.",
      runIds: batchRunIds,
    },
    proof("agent-evals", ok("record-notice"), "A notice writer was chosen by experiment and its output scored.", "Not run: the notice was never written."),
  ];
}
