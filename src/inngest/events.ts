import { eventType } from "inngest";
import { z } from "zod";

export const noticeBenchRequested = eventType("permit/notice.bench", {
  schema: z.object({
    benchId: z.string(),
    caseRef: z.string(),
    reason: z.string().max(280),
    lampState: z.enum(["ON", "OFF"]),
    countersigned: z.boolean(),
    variant: z.enum(["gazette", "telegram"]).optional(),
  }),
});
