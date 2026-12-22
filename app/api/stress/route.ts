import { after } from "next/server";
import { DRILL_PLAN, runDrill } from "@/src/server/drills";
import { actor, addressKey, body, handle, id, Refusal, reply } from "@/src/server/http";
import { store } from "@/src/server/store";
import { reportUsage } from "@/src/server/usage";
import { DRILLS, type DrillKind } from "@/shared/domain";

export const maxDuration = 30;

export const GET = handle(async (req) => {
  const who = await actor(req, new URL(req.url).searchParams.get("desk"));
  return reply(await store("drills", { actor: who }));
});

export const POST = handle(async (req) => {
  const input = await body(req);
  const who = await actor(req, input.sessionId);
  const kind = input.kind as DrillKind;
  if (!DRILLS.includes(kind)) throw new Refusal(400, "invalid", "No such drill.");
  const replay =
    kind === "replay-filing" ? await store("caseView", { actor: who, requestId: id(input.requestId, "req") }) : undefined;
  const { drillId } = await store("createDrill", {
    actor: who,
    kind,
    addressKey: addressKey(req),
    detail: { ...DRILL_PLAN[kind], ...(replay ? { requestId: replay.id } : {}) },
  });
  await runDrill(kind, drillId, replay);
  after(reportUsage);
  return reply({ drillId }, 201);
});
