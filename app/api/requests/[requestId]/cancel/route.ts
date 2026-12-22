import { caseCancelled } from "@/src/inngest/events";
import { deliver } from "@/src/server/dispatch";
import { actor, addressKey, body, handle, id, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

/** Withdraws a case. The ledger decides; the event stops the run. */
export const POST = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const input = await body(req);
  const who = await actor(req, input.sessionId);
  const result = await store("cancel", { actor: who, requestId, addressKey: addressKey(req) });
  // The withdrawal stands from the moment the ledger takes it: the lever checks.
  const delivered = result.cancelled
    ? await deliver({ ...caseCancelled.create({ requestId }), id: `cancel:${requestId}` })
    : true;
  return reply({ ...result, delivered });
});
