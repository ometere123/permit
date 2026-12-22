import { actor, handle, id, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

/** The signed receipt. Public for exhibits; otherwise only for the desk that filed it. */
export const GET = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const desk = new URL(req.url).searchParams.get("desk");
  const receipt = await store("receipt", { requestId, actor: desk ? await actor(req, desk) : undefined });
  return reply(receipt);
});
