import "server-only";
import { inngest } from "@/src/inngest/client";
import { auditDrillRequested, attestationStamped, caseRequested, draftEdited, noticeBenchRequested } from "@/src/inngest/events";
import { BENCH_CASES } from "@/shared/bench-cases";
import type { CaseView } from "@/shared/contract";
import type { DrillKind } from "@/shared/domain";
import { NOTICE_VARIANTS } from "@/shared/notice";

/**
 * The bounded stress drills. Each one is a fixed script: a visitor picks which,
 * never how many events or what is in them.
 */
export const DRILL_PLAN: Record<DrillKind, Record<string, unknown>> = {
  "debounce-burst": { sent: 6, quietPeriod: "2s", expects: "one preview run, holding revision 6" },
  "queue-priority": { sent: 6, routine: 5, urgent: 1, throttle: "1 start per 3s", expects: "the urgent file, sent last, starts before earlier routine ones" },
  "batch-flood": { sent: 12, maxSize: 5, timeout: "3s", expects: "no batch larger than 5 and no stamp lost" },
  "notice-bench": { sent: BENCH_CASES.length * NOTICE_VARIANTS.length, cases: BENCH_CASES.length, variants: NOTICE_VARIANTS.length },
  "replay-filing": { sent: 2, expects: "the same case filed twice more opens no second run" },
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runDrill(kind: DrillKind, drillId: string, replay?: CaseView) {
  switch (kind) {
    case "debounce-burst": {
      const reasons = ["Bed", "Bedti", "Bedtime", "Bedtime, p", "Bedtime, plea", "Bedtime, please."];
      for (const [index, reason] of reasons.entries()) {
        await inngest.send({
          ...draftEdited.create({ draftId: drillId, revision: index + 1, reason, drillId }),
          id: `drill:${drillId}:${index + 1}`,
        });
        await sleep(150);
      }
      return;
    }
    case "queue-priority": {
      const mark = (label: string, priority: "routine" | "urgent") => ({
        ...auditDrillRequested.create({ drillId, label, priority, sentAt: Date.now() }),
        id: `drill:${drillId}:${label}`,
      });
      await inngest.send([1, 2, 3, 4, 5].map((n) => mark(`routine-${n}`, "routine")));
      await sleep(700);
      await inngest.send(mark("urgent-6", "urgent"));
      return;
    }
    case "batch-flood":
      await inngest.send(
        Array.from({ length: 12 }, (_, i) => ({
          ...attestationStamped.create({ requestId: drillId, attestationId: `${drillId}:stamp-${String(i + 1).padStart(2, "0")}` }),
          id: `drill:${drillId}:${i + 1}`,
        })),
      );
      return;
    case "notice-bench":
      await inngest.send(
        BENCH_CASES.flatMap((c) =>
          NOTICE_VARIANTS.map((variant) => ({
            ...noticeBenchRequested.create({ benchId: drillId, caseRef: c.id, reason: c.reason, lampState: "ON", countersigned: false, variant }),
            id: `drill:${drillId}:${c.id}:${variant}`,
          })),
        ),
      );
      return;
    case "replay-filing": {
      if (!replay) return;
      const event = caseRequested.create({ requestId: replay.id, lampId: replay.lamp.id, priority: replay.priority });
      // Once with the original id (event deduplication) and once with a new one
      // (function idempotency).
      await inngest.send({ ...event, id: `case:${replay.id}` });
      await inngest.send({ ...event, id: `case:${replay.id}:replay:${drillId}` });
      return;
    }
  }
}
