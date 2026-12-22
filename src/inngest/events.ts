import { eventType, invoke } from "inngest";
import { z } from "zod";

const requestId = z.string().max(64);
const dept = z.enum(["seal", "energy", "paper", "clerk"]);
const priority = z.enum(["routine", "urgent"]);

export const draftEdited = eventType("permit/draft.edited", {
  schema: z.object({
    draftId: z.string().max(64),
    revision: z.number().int(),
    reason: z.string().max(200),
    drillId: z.string().max(64).optional(),
  }),
});

export const caseRequested = eventType("permit/case.requested", {
  schema: z.object({ requestId, lampId: z.string().max(64), priority }),
});

export const approvalGranted = eventType("permit/approval.granted", {
  schema: z.object({ requestId, nonceHash: z.string().max(64) }),
});

export const caseCancelled = eventType("permit/case.cancelled", {
  schema: z.object({ requestId }),
});

export const departmentRequested = eventType("permit/department.requested", {
  schema: z.object({ requestId, dept, recall: z.boolean() }),
});

export const attestationStamped = eventType("permit/attestation.stamped", {
  schema: z.object({ requestId, attestationId: z.string().max(128) }),
});

export const cohortReconciled = eventType("permit/cohort.reconciled", {
  schema: z.object({ requestId, batchId: z.string().max(64) }),
});

export const auditDrillRequested = eventType("permit/audit.drill", {
  schema: z.object({ drillId: z.string().max(64), label: z.string().max(32), priority, sentAt: z.number() }),
});

export const noticeBenchRequested = eventType("permit/notice.bench", {
  schema: z.object({
    benchId: z.string().max(64),
    caseRef: z.string().max(64),
    reason: z.string().max(280),
    lampState: z.enum(["ON", "OFF"]),
    countersigned: z.boolean(),
    variant: z.enum(["gazette", "telegram"]).optional(),
  }),
});

export const auditInvoked = invoke(z.object({ requestId, priority }));
export const leverInvoked = invoke(z.object({ requestId, lampId: z.string().max(64), slow: z.boolean() }));
