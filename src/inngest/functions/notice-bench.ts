import { experiment } from "inngest";
import { scoreNotice, writeNotice } from "../../../shared/notice";
import { inngest } from "../client";
import { noticeBenchRequested } from "../events";

/**
 * The declared-cases comparison: the same notice experiment the case runs,
 * driven over a fixed set of inputs so the two writers can be compared.
 */
export const noticeBench = inngest.createFunction(
  { id: "notice-bench", triggers: [noticeBenchRequested] },
  async ({ event, step, group, runId }) => {
    const facts = event.data;

    const { result, variant, experimentRef } = await group.experiment("notice-style-bench", {
      variants: {
        gazette: () => step.run("write-gazette", () => writeNotice("gazette", facts)),
        telegram: () => step.run("write-telegram", () => writeNotice("telegram", facts)),
      },
      select: facts.variant
        ? experiment.fixed(facts.variant)
        : experiment.weighted({ gazette: 50, telegram: 50 }),
    });

    const verdict = await step.run("score-notice", () => scoreNotice(result, facts));

    await step.score("record-accuracy", { name: "notice-accuracy", value: verdict.accuracy });

    await step.run("credit-variant", async () => {
      await inngest.score.experiment({
        name: "variant-accuracy",
        value: verdict.accuracy,
        experiment: experimentRef,
        runId,
      });
      await inngest.score.experiment({
        name: "variant-fits-ledger",
        value: verdict.fitsLedger,
        experiment: experimentRef,
        runId,
      });
    });

    return { benchId: facts.benchId, variant, notice: result, verdict };
  },
);
