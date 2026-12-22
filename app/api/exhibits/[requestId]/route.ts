import { handle, id, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

type Context = { params: Promise<{ requestId: string }> };

export const GET = handle(async (_req, { params }: Context) =>
  reply(await store("exhibit", { requestId: id((await params).requestId, "req") })),
);
