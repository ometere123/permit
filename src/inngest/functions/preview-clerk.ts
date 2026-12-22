import { writeNotice } from "@/shared/notice";
import { store } from "@/src/server/store";
import { inngest } from "../client";
import { draftEdited } from "../events";

export const previewClerk = inngest.createFunction(
  {
    id: "preview-clerk",
    name: "Preview clerk",
    triggers: [draftEdited],
    // 8. Debounce: wait for two quiet seconds, then read only the latest draft.
    debounce: { key: "event.data.draftId", period: "2s", timeout: "10s" },
  },
  async ({ event, step, runId }) =>
    step.run("write-preview", async () => {
      const { draftId, revision, reason, drillId } = event.data;
      if (drillId) {
        await store("drillMark", { drillId, label: "preview", runId, functionId: "preview-clerk", sentAt: Date.now(), detail: { revision, reason } });
      } else {
        const text = writeNotice("gazette", { caseRef: "DRAFT", reason, lampState: "ON", countersigned: false });
        await store("writePreview", { draftId, revision, text, runId });
      }
      return { revision };
    }),
);
