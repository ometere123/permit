import { actor, handle, id, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

export const GET = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const query = new URL(req.url).searchParams;
  const who = await actor(req, query.get("desk"));
  const view = await store("caseView", { actor: who, requestId });
  // `after` pages the timeline by sequence number.
  const after = Number(query.get("after") ?? 0) || 0;
  return reply(after ? { ...view, journal: view.journal.filter((entry) => entry.seq > after) } : view);
});
