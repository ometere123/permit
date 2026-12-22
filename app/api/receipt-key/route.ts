import { handle, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

export const GET = handle(async () => reply(await store("receiptKey", {})));
