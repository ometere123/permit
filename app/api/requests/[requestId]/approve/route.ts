import { inngest } from "@/src/inngest/client";
import { approvalGranted } from "@/src/inngest/events";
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
  await inngest.send({
    ...approvalGranted.create({ requestId, nonceHash: approval.nonceHash }),
    id: `approve:${requestId}:${approval.nonceHash}`,
  });
  return reply({ approved: true, repeated: approval.repeated });
});
