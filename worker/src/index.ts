import type { StoreOp, StoreOps } from "../../shared/contract";
import { STORE_ERROR_STATUS } from "../../shared/contract";
import { authorise } from "./auth";
import { type Env, StoreError } from "./db";
import * as records from "./records";
import * as visitor from "./visitor";
import * as workflow from "./workflow";

type Handlers = { [K in StoreOp]: (env: Env, args: StoreOps[K][0]) => Promise<StoreOps[K][1]> };

const dispatchFailed: Handlers["dispatchFailed"] = async (env, a) => {
  await workflow.setStatus(env, { requestId: a.requestId, status: "FAILED", reason: a.message });
  return null;
};

const handlers: Handlers = {
  createSession: visitor.createSession,
  desk: visitor.desk,
  editDraft: visitor.editDraft,
  createCase: visitor.createCase,
  approve: visitor.approve,
  cancel: visitor.cancel,
  feedback: visitor.feedback,
  createDrill: visitor.createDrill,
  drills: visitor.drills,
  dispatchFailed,
  validate: workflow.validate,
  journal: workflow.journal,
  setStatus: workflow.setStatus,
  stamp: workflow.stamp,
  consumeFault: workflow.consumeFault,
  openApproval: workflow.openApproval,
  approvalState: workflow.approvalState,
  convene: workflow.convene,
  departmentBrief: workflow.departmentBrief,
  attest: workflow.attest,
  reconcileBatch: workflow.reconcileBatch,
  tally: workflow.tally,
  cooldown: workflow.cooldown,
  recordNotice: workflow.recordNotice,
  commit: workflow.commit,
  writePreview: workflow.writePreview,
  drillMark: workflow.drillMark,
  caseView: records.caseView,
  runIndex: records.runIndex,
  fileNativeRuns: records.fileNativeRuns,
  sealReceipt: records.sealReceipt,
  receipt: records.receipt,
  receiptKey: (env) => records.publicKey(env),
  exhibits: (env) => records.exhibits(env),
  exhibit: records.exhibit,
  publish: records.publish,
  health: records.health,
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const MAX_BODY = 64 * 1024;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!(await authorise(request, env))) return reply(401, { error: { code: "unauthorized", message: "Not the Department." } });
    const op = new URL(request.url).pathname.replace(/^\/op\//, "") as StoreOp;
    if (request.method !== "POST" || !Object.hasOwn(handlers, op)) return reply(404, { error: { code: "not_found", message: "No such operation." } });
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: { code: "invalid", message: "Request too large." } });
      const handler = handlers[op] as (env: Env, args: unknown) => Promise<unknown>;
      return reply(200, { result: await handler(env, JSON.parse(text || "{}")) });
    } catch (error) {
      if (error instanceof StoreError) return reply(STORE_ERROR_STATUS[error.code], { error: { code: error.code, message: error.message } });
      console.error("store failure", op, error instanceof Error ? error.message : String(error));
      return reply(500, { error: { code: "conflict", message: "The ledger could not complete that entry." } });
    }
  },
} satisfies ExportedHandler<Env>;
