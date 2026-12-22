import { after } from "next/server";
import { caseRequested } from "@/src/inngest/events";
import { deliver } from "@/src/server/dispatch";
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
  // The form is on file whatever happens next. A repeat of the same submission
  // sends the same event again: Inngest keeps one, and one run is all a case gets.
  const delivered = await deliver({
    ...caseRequested.create({ requestId: filed.requestId, lampId: filed.lampId, priority: filed.priority }),
    id: `case:${filed.requestId}`,
  });
  if (delivered) after(reportUsage);
  const status = filed.repeated ? 200 : delivered ? 201 : 202;
  return reply({ ...filed, delivery: delivered ? "sent" : "pending" }, status);
});
