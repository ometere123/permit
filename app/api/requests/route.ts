import { after } from "next/server";
import { inngest } from "@/src/inngest/client";
import { caseRequested } from "@/src/inngest/events";
import { actor, addressKey, body, handle, integer, operatorKey, Refusal, reply } from "@/src/server/http";
import { store } from "@/src/server/store";
import { reportUsage } from "@/src/server/usage";
import { FIXTURES, type Fixture } from "@/shared/domain";

/** Files an application: an immutable form first, then the event that starts its case. */
export const POST = handle(async (req) => {
  const input = await body(req);
  const who = await actor(req, input.sessionId);
  const fixtures = input.fixtures ?? [];
  if (!Array.isArray(fixtures) || fixtures.some((f) => !FIXTURES.includes(f as Fixture))) {
    throw new Refusal(400, "invalid", "Only the Department's declared drills can be attached.");
  }
  const filed = await store("createCase", {
    actor: who,
    revision: integer(input.revision),
    priority: input.priority === "urgent" ? "urgent" : "routine",
    fixtures: fixtures as Fixture[],
    addressKey: addressKey(req),
    operatorKey: operatorKey(req),
    key: typeof input.key === "string" ? input.key : undefined,
  });
  // A repeat of a submission already on file starts nothing new.
  if (filed.repeated) return reply(filed, 200);
  try {
    await inngest.send({
      ...caseRequested.create({ requestId: filed.requestId, lampId: filed.lampId, priority: filed.priority }),
      id: `case:${filed.requestId}`,
    });
  } catch (error) {
    await store("dispatchFailed", { requestId: filed.requestId, message: "The filing event could not be delivered to Inngest." });
    throw error;
  }
  after(reportUsage);
  return reply(filed, 201);
});
