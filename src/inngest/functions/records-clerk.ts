import { store } from "@/src/server/store";
import { nativeRun } from "@/src/server/inngest-api";
import { inngest } from "../client";
import { file } from "../journal";

const CASE_FUNCTION = "event.data.function_id == 'permit-process-case'";

/**
 * Runs when a case ends, however it ends. It copies Inngest's own account of
 * each run into the ledger (the free plan keeps traces for 24 hours) and seals
 * the receipt.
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

    const filed = await step.run("file-native-trace", async () => {
      const index = await store("runIndex", { requestId });
      const settled = await Promise.allSettled(index.map((r) => nativeRun(r.runId, r.functionId)));
      const runs = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
      await store("fileNativeRuns", { requestId, runs });
      return { runs: runs.length, expected: index.length };
    });

    await step.run("seal-receipt", () => store("sealReceipt", { requestId }));
    return filed;
  },
);
