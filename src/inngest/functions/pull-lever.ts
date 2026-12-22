import { TIMINGS } from "@/shared/domain";
import { store } from "@/src/server/store";
import { inngest } from "../client";
import { leverInvoked } from "../events";
import { observed, pause } from "../journal";

export const pullLever = inngest.createFunction(
  {
    id: "pull-lever",
    name: "Lever Room",
    triggers: [leverInvoked],
    // 6. Concurrency key: at most one lever in motion per lamp. This orders the
    // work; the ledger's conditional write is what guarantees a single effect.
    concurrency: { key: "event.data.lampId", limit: 1 },
    retries: 3,
  },
  async ({ event, step, runId, attempt }) => {
    const { requestId, slow } = event.data;
    const entry = { requestId, runId, attempt, functionId: "pull-lever", eventId: event.id ?? null };
    return step.run("throw-the-lever", async () => {
      const startedAt = Date.now();
      return observed(
        entry,
        "throw-the-lever",
        async () => {
          // The lever takes time to travel, so a second case has to queue.
          await pause(slow ? TIMINGS.slowLeverMillis : TIMINGS.leverMillis);
          return store("commit", { requestId, runId });
        },
        (v) => ({ committed: v.committed, startedAt, endedAt: Date.now() }),
      );
    });
  },
);
