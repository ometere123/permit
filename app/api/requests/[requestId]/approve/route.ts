import { approvalGranted } from "@/src/inngest/events";
import { deliver } from "@/src/server/dispatch";
import { actor, addressKey, body, handle, id, Refusal, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

/** The countersignature: recorded in the ledger, then announced to the waiting run. */
export const POST = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const input = await body(req);
  const who = await actor(req, input.sessionId);
  if (typeof input.nonce !== "string" || input.nonce.length > 64) {
    throw new Refusal(400, "invalid", "A countersignature needs the code on the form.");
  }
  const approval = await store("approve", { actor: who, requestId, nonce: input.nonce, addressKey: addressKey(req) });
  // A repeated press means the first announcement may have gone astray, or
  // arrived before the run was listening, so it goes again under a new id.
  const eventId = `approve:${requestId}:${approval.nonceHash}`;
  const delivered = await deliver({
    ...approvalGranted.create({ requestId, nonceHash: approval.nonceHash }),
    id: approval.repeated ? `${eventId}:${Date.now()}` : eventId,
  });
  // Recorded either way: the waiting run also reads the ledger between waits.
  return reply({ approved: true, repeated: approval.repeated, delivered });
});
