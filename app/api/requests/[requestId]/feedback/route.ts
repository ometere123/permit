import { inngest } from "@/src/inngest/client";
import { persist } from "@/src/server/dispatch";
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
  const { experimentRef, runId } = issued;
  const scored = experimentRef
    ? await persist(() => inngest.score.experiment({ name: "reader-approval", value: input.liked as boolean, experiment: experimentRef, runId }))
    : false;
  return reply({ recorded: true, scored, runId });
});
