import { body, handle, id, operatorKey, Refusal, reply } from "@/src/server/http";
import { orSaved, savedExhibits } from "@/src/server/saved";
import { store } from "@/src/server/store";

export const GET = handle(async () => reply(await orSaved(() => store("exhibits", {}), savedExhibits)));

/** Operator only: puts a finished case on public display, redacted. */
export const POST = handle(async (req) => {
  const input = await body(req);
  const key = operatorKey(req);
  if (!key) throw new Refusal(403, "forbidden", "Only the Department's operator can publish exhibits.");
  await store("publish", { operatorKey: key, requestId: id(input.requestId, "req"), title: String(input.title ?? "Exhibit") });
  return reply({ published: true });
});
