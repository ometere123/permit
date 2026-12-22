import { startLocalStore } from "../../scripts/lib/local-store";
import type { Actor, StoreArgs, StoreOp } from "../../shared/contract";
import { DEPARTMENTS, type Fixture } from "../../shared/domain";
import { callStore, type StoreTransport } from "../../shared/store-client";

export async function harness(bindings?: Record<string, string>) {
  const local = await startLocalStore({ bindings });
  const transport: StoreTransport = { url: local.url, token: () => "local-dev-token" };
  const call = <K extends StoreOp>(op: K, args: StoreArgs<K>) => callStore(transport, op, args);
  let counter = 0;
  const address = () => `addr-${++counter}-${Math.random().toString(36).slice(2)}`;

  const open = async () => {
    const s = await call("createSession", { addressKey: address(), operatorKey: "local-operator-key" });
    return { ...s, actor: { sessionId: s.sessionId, token: s.token } satisfies Actor };
  };

  const file = async (actor: Actor, fixtures: Fixture[] = [], reason = "The bulb has seen enough.") => {
    const desk = await call("desk", { actor });
    const revision = desk.draft.reason === reason ? desk.draft.revision : desk.draft.revision + 1;
    await call("editDraft", { actor, revision, reason, addressKey: address() });
    return call("createCase", { actor, revision, priority: "routine", fixtures, addressKey: address() });
  };

  /** Drives a case to the lever exactly as the workflow would. */
  const ready = async (actor: Actor, requestId: string, departments: readonly string[] = DEPARTMENTS) => {
    await call("validate", { requestId, runId: "run-a" });
    await call("setStatus", { requestId, status: "AUDITING" });
    await call("openApproval", { requestId, windowSeconds: 60 });
    const view = await call("caseView", { actor, requestId });
    await call("approve", { actor, requestId, nonce: view.approval.nonce!, addressKey: address() });
    await call("convene", { requestId });
    for (const dept of departments) {
      await call("attest", { requestId, dept: dept as never, attestationId: `${requestId}:${dept}`, eventId: `e:${dept}`, runId: `run-${dept}`, outcome: "PASSED", evidence: "checked" });
    }
    await call("reconcileBatch", { batchId: `batch:${requestId}`, entries: departments.map((d) => ({ requestId, attestationId: `${requestId}:${d}` })) });
    await call("setStatus", { requestId, status: "EVALUATING" });
  };

  return { ...local, call, open, file, ready, address };
}
