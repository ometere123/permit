import { experiment, NonRetriableError, RetryAfterError } from "inngest";
import { writeNotice, type NoticeVariant } from "@/shared/notice";
import { caseNumber, DEPARTMENTS, isTerminal, TIMINGS } from "@/shared/domain";
import { store } from "@/src/server/store";
import { inngest } from "../client";
import { approvalGranted, caseCancelled, caseRequested, cohortReconciled, departmentRequested } from "../events";
import { type Entry, file, observed } from "../journal";
import { photonicAudit } from "./photonic-audit";
import { pullLever } from "./pull-lever";

const BARRIER_ROUNDS = 5;

export const processCase = inngest.createFunction(
  {
    id: "process-case",
    triggers: [caseRequested],
    // A repeated filing opens no second run for 24 hours. After that the
    // ledger still refuses a case that has already ended.
    idempotency: "event.data.requestId",
    // Withdrawal stops the run wherever it is waiting.
    cancelOn: [{ event: caseCancelled, match: "data.requestId" }],
    retries: 3,
    onFailure: async ({ event, error, step }) => {
      const { requestId } = event.data.event.data as { requestId: string };
      await step.run("record-failure", () =>
        store("setStatus", { requestId, status: "FAILED", reason: `The workflow gave up: ${error.message.slice(0, 160)}` }),
      );
    },
  },
  async ({ event, step, group, runId, attempt }) => {
    const { requestId } = event.data;
    const entry: Entry = { requestId, runId, attempt, functionId: "process-case", eventId: event.id ?? null };

    // 1. Durable steps and 2. fail fast.
    const filed = await step.run("record-application", () =>
      observed(entry, "record-application", async () => {
        const result = await store("validate", { requestId, runId });
        if (!result.ok) throw new NonRetriableError(result.reason);
        return result.case;
      }),
    );

    await step.run("stamp-case-file", () =>
      observed(
        entry,
        "stamp-case-file",
        async () => {
          await store("setStatus", { requestId, status: "AUDITING" });
          return store("stamp", { requestId, stamp: "intake", runId });
        },
        (s) => ({ newStamp: s.inserted, stampsOnFile: s.total }),
      ),
    );

    await step.run("press-stamp-ledger", () =>
      observed(
        entry,
        "press-stamp-ledger",
        async () => {
          const fault = await store("consumeFault", { requestId, fault: "stamp-outage" });
          if (fault.fire) throw new RetryAfterError("The stamp press jammed (requested outage drill).", "2s");
          return store("stamp", { requestId, stamp: "ledger", runId });
        },
        (s) => ({ newStamp: s.inserted, stampsOnFile: s.total }),
      ),
    );

    // 3. Invoke. The audit is its own function, throttled and prioritised.
    await step.invoke("call-photonic-audit", {
      function: photonicAudit,
      data: { requestId, priority: filed.priority },
      timeout: "5m",
    });

    // 4. Wait for event.
    const windowSeconds = filed.fixtures.includes("short-window") ? TIMINGS.shortWindowSeconds : TIMINGS.approvalWindowSeconds;
    const window = await step.run("open-countersignature-window", () =>
      observed(entry, "open-countersignature-window", () => store("openApproval", { requestId, windowSeconds }), (w) => ({ deadline: w.deadline })),
    );

    // The approval could land before the listener exists, so the wait is taken
    // in slices with a look at the ledger between them.
    let countersigned: "event" | "ledger" | null = null;
    let remaining = windowSeconds;
    for (const [index, slice] of [20, 40, 80, 160].entries()) {
      const seconds = Math.min(slice, remaining);
      if (seconds <= 0) break;
      remaining -= seconds;
      const approval = await step.waitForEvent(`await-countersignature-${index}`, {
        event: approvalGranted,
        if: `async.data.requestId == '${requestId}' && async.data.nonceHash == '${window.nonceHash}'`,
        timeout: `${seconds}s`,
      });
      const state = await step.run(`check-countersignature-${index}`, () => store("approvalState", { requestId }));
      if (state.state === "approved") countersigned = approval ? "event" : "ledger";
      // Withdrawn, and the cancellation event never reached this run: stop here.
      if (state.state === "closed") return { status: state.status };
      if (state.state !== "pending") break;
    }

    if (!countersigned) {
      const closed = await step.run("expire-application", () =>
        observed(entry, "expire-application", () =>
          store("setStatus", { requestId, status: "EXPIRED", reason: "No countersignature arrived before the window shut." }),
        ),
      );
      // The ledger will not expire a signed case: a signature that landed as
      // the window shut is honoured.
      if (closed.status !== "WAITING_APPROVAL") return { status: closed.status };
      countersigned = "ledger";
    }

    await step.run("accept-countersignature", () => file(entry, "accept-countersignature", "ok", { via: countersigned }));

    // 9. Fan-out. The expected members are fixed before anything is sent.
    await step.run("convene-departments", () =>
      observed(entry, "convene-departments", () => store("convene", { requestId }), () => ({ expected: DEPARTMENTS })),
    );
    await step.sendEvent(
      "fan-out-departments",
      DEPARTMENTS.map((dept) => ({ ...departmentRequested.create({ requestId, dept, recall: false }), id: `dept:${requestId}:${dept}` })),
    );

    let complete = false;
    let quiet = false;
    let recalled = false;
    for (let round = 0; round < BARRIER_ROUNDS && !complete; round++) {
      const votes = await step.run(`tally-attestations-${round}`, () => store("tally", { requestId }));
      if (isTerminal(votes.status)) return { status: votes.status };
      if (votes.complete) {
        complete = true;
        break;
      }
      if (votes.failed.length) break;
      // Bounded recovery: after a quiet spell, missing departments are asked
      // once more.
      if (quiet && !recalled && votes.missing.length) {
        recalled = true;
        await step.sendEvent(
          "recall-missing-departments",
          votes.missing.map((dept) => ({ ...departmentRequested.create({ requestId, dept, recall: true }), id: `dept:${requestId}:${dept}:recall` })),
        );
        await step.run("note-recall", () => file(entry, "recall-missing-departments", "ok", { recalled: votes.missing }));
      }
      const announced = await step.waitForEvent(`await-stamp-ledger-${round}`, { event: cohortReconciled, match: "data.requestId", timeout: "8s" });
      quiet = announced === null;
    }
    if (!complete) {
      complete = (await step.run("tally-attestations-final", () => store("tally", { requestId }))).complete;
    }
    if (!complete) {
      await step.run("block-application", () =>
        observed(entry, "block-application", () =>
          store("setStatus", { requestId, status: "BLOCKED", reason: "A required department never filed its attestation." }),
        ),
      );
      return { status: "BLOCKED" };
    }

    // 5. Sleep, cancellable.
    const cooling = await step.run("begin-cooling-off", () =>
      observed(entry, "begin-cooling-off", () => store("cooldown", { requestId }), (c) => ({ until: c.until })),
    );
    await step.sleepUntil("ceremonial-cooling-off", new Date(cooling.until));
    const awake = await step.run("after-cooling-off", async () => {
      const state = await store("setStatus", { requestId, status: "EVALUATING" });
      if (!isTerminal(state.status)) await file(entry, "after-cooling-off", "ok");
      return state;
    });
    if (isTerminal(awake.status)) return { status: awake.status };

    // 12. Agent evals: pick a writer, then grade what it actually wrote.
    const facts = await step.run("gather-the-facts", async () => {
      const brief = await store("departmentBrief", { requestId, dept: "clerk" });
      return { caseRef: caseNumber(requestId), reason: brief.reason, lampState: brief.lampState, countersigned: brief.approvedAt !== null };
    });
    const write = (variant: NoticeVariant) => () =>
      step.run(`write-notice-${variant}`, () => writeNotice(variant, facts));
    const { result: notice, variant, experimentRef } = await group.experiment("notice-style", {
      variants: { gazette: write("gazette"), telegram: write("telegram") },
      select: experiment.weighted({ gazette: 50, telegram: 50 }),
    });
    // The ledger grades the text it is given; the score below is the ledger's.
    const verdict = await step.run("record-notice", () =>
      observed(
        entry,
        "record-notice",
        () =>
          store("recordNotice", {
            requestId,
            notice: { variant: variant as NoticeVariant, text: notice, runId, experimentRef, writer: "deterministic-template" },
          }),
        (v) => ({ variant, accuracy: v.accuracy, fitsLedger: v.fitsLedger }),
      ),
    );
    await step.score("score-notice-accuracy", { name: "notice-accuracy", value: verdict.accuracy });
    await step.run("credit-variant", async () => {
      await inngest.score.experiment({ name: "variant-accuracy", value: verdict.accuracy, experiment: experimentRef, runId });
      await inngest.score.experiment({ name: "variant-fits-ledger", value: verdict.fitsLedger, experiment: experimentRef, runId });
    });

    // 6. The lever, one case per lamp at a time.
    const outcome = await step.invoke("call-lever-room", {
      function: pullLever,
      data: { requestId, lampId: filed.lampId, slow: filed.fixtures.includes("slow-lever") },
      timeout: "5m",
    });

    return { status: outcome.committed ? "COMPLETED" : outcome.status };
  },
);
