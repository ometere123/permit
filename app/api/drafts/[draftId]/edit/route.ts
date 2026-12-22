import { inngest } from "@/src/inngest/client";
import { draftEdited } from "@/src/inngest/events";
import { actor, addressKey, body, handle, id, integer, Refusal, reply } from "@/src/server/http";
import { store } from "@/src/server/store";
import { REASON_MAX } from "@/shared/domain";

/** Saves a draft revision and tells the preview clerk about it. */
type Context = { params: Promise<{ draftId: string }> };

export const POST = handle(async (req, { params }: Context) => {
  const draftId = id((await params).draftId, "drf");
  const input = await body(req);
  const who = await actor(req, input.sessionId);
  if (typeof input.reason !== "string" || input.reason.length > REASON_MAX) {
    throw new Refusal(400, "invalid", `The reason must be at most ${REASON_MAX} characters.`);
  }
  const desk = await store("desk", { actor: who });
  if (desk.draft.id !== draftId) throw new Refusal(404, "not_found", "No such draft on your desk.");
  const { announce, ...draft } = await store("editDraft", {
    actor: who,
    revision: integer(input.revision),
    reason: input.reason,
    addressKey: addressKey(req),
  });
  if (announce && draft.reason.trim()) {
    await inngest.send({
      ...draftEdited.create({ draftId: draft.id, revision: draft.revision, reason: draft.reason }),
      id: `draft:${draft.id}:${draft.revision}`,
    });
  }
  return reply(draft);
});
