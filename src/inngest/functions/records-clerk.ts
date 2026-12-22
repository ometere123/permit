import { store } from "@/src/server/store";
import type { NativeRun } from "@/shared/contract";
import { runSpans, runStatus } from "@/src/server/inngest-api";
import { inngest } from "../client";
import { file } from "../journal";

const CASE_FUNCTION = "event.data.function_id == 'permit-process-case'";

/**
 * Runs when a case ends, however it ends. It copies Inngest's own account of
 * each run into the ledger (the free plan keeps traces for 24 hours) and seals
 * the receipt. Inngest writes step traces a little after a run ends, so those
 * are collected afterwards, in as many as three visits to the archive.
 */
export const recordsClerk = inngest.createFunction(
  {
    id: "records-clerk",
    name: "Records Office",
    triggers: [
      { event: "inngest/function.finished", if: CASE_FUNCTION },
      { event: "inngest/function.cancelled", if: CASE_FUNCTION },
    ],
    retries: 3,
    // One clerk at the archive at a time: the reading desk is rate limited.
    concurrency: { limit: 1 },
  },
  async ({ event, step, runId, attempt }) => {
    const data = event.data as { run_id: string; event?: { data?: { requestId?: string } } };
    const requestId = data.event?.data?.requestId;
    if (!requestId) return { filed: false };

    if (event.name === "inngest/function.cancelled") {
      await step.run("note-cancellation", () =>
        file({ requestId, runId: data.run_id, attempt, functionId: "process-case" }, "cancellation-observed", "ok", { observedBy: runId }),
      );
    }

    await step.sleep("let-the-ink-dry", "8s");

    const filed = await step.run("file-run-statuses", async () => {
      const index = await store("runIndex", { requestId });
      const runs: NativeRun[] = [];
      for (const entry of index) {
        try {
          runs.push(await runStatus(entry.runId, entry.functionId));
        } catch {
          // Left out; the receipt will say this one was not captured.
        }
      }
      await store("fileNativeRuns", { requestId, runs });
      return { runs: runs.length, expected: index.length };
    });

    await step.run("seal-receipt", () => store("sealReceipt", { requestId }));

    let untraced = filed.expected;
    for (let round = 0; round < 3 && untraced > 0; round++) {
      await step.sleep(`wait-for-the-archive-${round}`, "20s");
      untraced = await step.run(`file-native-traces-${round}`, async () => {
        const pending = (await store("runIndex", { requestId })).filter((entry) => entry.spans === 0);
        const runs: NativeRun[] = [];
        for (const entry of pending) {
          try {
            const spans = await runSpans(entry.runId);
            if (spans.length) runs.push({ ...(await runStatus(entry.runId, entry.functionId)), spans });
          } catch {
            // Tried again on the next visit.
          }
        }
        await store("fileNativeRuns", { requestId, runs });
        return pending.length - runs.length;
      });
    }

    return { ...filed, untraced };
  },
);
