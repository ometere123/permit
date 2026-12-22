import { experiment } from "inngest";
import { scoreNotice, writeNotice, type NoticeVariant } from "@/shared/notice";
import { store } from "@/src/server/store";
import { inngest } from "../client";
import { noticeBenchRequested } from "../events";

/**
 * The declared-cases comparison: the same two writers the case uses, run over
 * a fixed set of inputs with each variant pinned, so they can be compared.
 */
export const noticeBench = inngest.createFunction(
  { id: "notice-bench", name: "Notice test bench", triggers: [noticeBenchRequested] },
  async ({ event, step, group, runId }) => {
    const facts = event.data;
    const write = (variant: NoticeVariant) => () => step.run(`write-notice-${variant}`, () => writeNotice(variant, facts));

    const { result, variant, experimentRef } = await group.experiment("notice-style-bench", {
      variants: { gazette: write("gazette"), telegram: write("telegram") },
      select: facts.variant ? experiment.fixed(facts.variant) : experiment.weighted({ gazette: 50, telegram: 50 }),
    });

    const verdict = await step.run("score-notice", () => scoreNotice(result, facts));
    await step.score("record-accuracy", { name: "notice-accuracy", value: verdict.accuracy });
    await step.run("credit-variant", async () => {
      await inngest.score.experiment({ name: "variant-accuracy", value: verdict.accuracy, experiment: experimentRef, runId });
      await inngest.score.experiment({ name: "variant-fits-ledger", value: verdict.fitsLedger, experiment: experimentRef, runId });
      if (facts.benchId.startsWith("drl_")) {
        await store("drillMark", {
          drillId: facts.benchId,
          label: `${facts.caseRef}:${variant}`,
          runId,
          functionId: "notice-bench",
          sentAt: Date.now(),
          detail: { variant, accuracy: verdict.accuracy, fitsLedger: verdict.fitsLedger, failed: verdict.checks.filter((c) => !c.passed).map((c) => c.id), notice: result },
        });
      }
    });

    return { benchId: facts.benchId, variant, notice: result, verdict };
  },
);
