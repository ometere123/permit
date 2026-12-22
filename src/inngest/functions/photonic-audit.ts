import { store } from "@/src/server/store";
import { inngest } from "../client";
import { auditDrillRequested, auditInvoked } from "../events";
import { observed, pause } from "../journal";

/** The department's one photometer: one reading at a time, spaced out. */
export const photonicAudit = inngest.createFunction(
  {
    id: "photonic-audit",
    name: "Department of Photonic Audits",
    triggers: [auditInvoked, auditDrillRequested],
    // 7. Throttling: audits start no faster than one every three seconds.
    throttle: { limit: 1, period: "3s" },
    concurrency: { limit: 1 },
    // 10. Priority: urgent files jump ahead of files queued in the last ten minutes.
    priority: { run: "event.data.priority == 'urgent' ? 600 : 0" },
    retries: 2,
  },
  async ({ event, step, runId, attempt }) =>
    step.run("measure-the-glow", async () => {
      const startedAt = Date.now();
      const data = event.data;
      if ("drillId" in data) {
        await store("drillMark", {
          drillId: data.drillId,
          label: data.label,
          runId,
          functionId: "photonic-audit",
          sentAt: data.sentAt,
          detail: { priority: data.priority },
        });
        await pause(1500);
        return { measuredAt: startedAt };
      }
      const entry = { requestId: data.requestId, runId, attempt, functionId: "photonic-audit", eventId: event.id ?? null };
      return observed(
        entry,
        "measure-the-glow",
        async () => {
          await pause(800);
          return { measuredAt: startedAt };
        },
        () => ({ priority: data.priority, startedAt }),
      );
    }),
);
