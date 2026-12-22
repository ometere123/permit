import { handle, id, reply } from "@/src/server/http";
import { orSaved, savedView } from "@/src/server/saved";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

export const GET = handle(async (_req, { params }: Context) => {
  const requestId = id((await params).requestId, "req");
  return reply(await orSaved(() => store("exhibit", { requestId }), () => savedView(requestId)));
});
