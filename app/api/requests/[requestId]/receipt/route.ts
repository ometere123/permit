import { actor, handle, id, reply } from "@/src/server/http";
import { orSaved, savedReceipt } from "@/src/server/saved";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

/** The signed receipt. Public for exhibits; otherwise only for the desk that filed it. */
export const GET = handle(async (req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  const desk = new URL(req.url).searchParams.get("desk");
  if (desk) return reply(await store("receipt", { requestId, actor: await actor(req, desk) }));
  return reply(await orSaved(() => store("receipt", { requestId }), () => savedReceipt(requestId)));
});
