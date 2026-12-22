import { store } from "@/src/server/store";
import { inngest } from "../client";
import { attestationStamped, cohortReconciled } from "../events";
import { file } from "../journal";

export const stampLedger = inngest.createFunction(
  {
    id: "stamp-ledger",
    name: "Stamp ledger",
    triggers: [attestationStamped],
    // 11. Batching: up to five stamps, or whatever arrives in three seconds.
    batchEvents: { maxSize: 5, timeout: "3s" },
    retries: 3,
  },
  async ({ events, step, runId, attempt }) => {
    const entries = events.map((e) => ({ requestId: e.data.requestId, attestationId: e.data.attestationId }));
    const cases = [...new Set(entries.map((e) => e.requestId))].filter((id) => id.startsWith("req_"));

    const batch = await step.run("write-ledger-batch", async () => {
      const written = await store("reconcileBatch", { batchId: runId, entries });
      // Drill stamps belong to no case; record what each batch held instead.
      for (const e of entries.filter((entry) => entry.requestId.startsWith("drl_"))) {
        await store("drillMark", {
          drillId: e.requestId,
          label: e.attestationId,
          runId,
          functionId: "stamp-ledger",
          sentAt: Date.now(),
          detail: { eventsInBatch: written.eventCount },
        });
      }
      for (const requestId of cases) {
        await file({ requestId, runId, attempt, functionId: "stamp-ledger" }, "write-ledger-batch", "ok", {
          eventsInBatch: written.eventCount,
          newRows: written.newRows,
        });
      }
      return written;
    });

    if (cases.length) {
      await step.sendEvent(
        "announce-reconciled",
        cases.map((requestId) => ({ ...cohortReconciled.create({ requestId, batchId: batch.id }), id: `reconciled:${batch.id}:${requestId}` })),
      );
    }
    return { events: batch.eventCount, newRows: batch.newRows };
  },
);
