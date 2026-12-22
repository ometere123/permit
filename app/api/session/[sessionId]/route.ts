import { actor, handle, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

export const GET = handle(async (req, { params }: { params: Promise<{ sessionId: string }> }) =>
  reply(await store("desk", { actor: await actor(req, (await params).sessionId) })),
);
