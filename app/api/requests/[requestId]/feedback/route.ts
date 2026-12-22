import { inngest } from "@/src/inngest/client";
import { actor, body, handle, id, Refusal, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

/** A reader's verdict on the notice, scored against the variant that wrote it. */
export const POST = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const input = await body(req);
  const who = await actor(req, input.sessionId);
  if (typeof input.liked !== "boolean") throw new Refusal(400, "invalid", "Say whether the notice passes.");
  const issued = await store("feedback", { actor: who, requestId, liked: input.liked });
  if (issued.experimentRef) {
    await inngest.score.experiment({
      name: "reader-approval",
      value: input.liked,
      experiment: issued.experimentRef,
      runId: issued.runId,
    });
  }
  return reply({ recorded: true });
});
