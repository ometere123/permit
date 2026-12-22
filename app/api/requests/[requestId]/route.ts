import { actor, handle, id, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

export const GET = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const who = await actor(req, new URL(req.url).searchParams.get("desk"));
  return reply(await store("caseView", { actor: who, requestId }));
});
