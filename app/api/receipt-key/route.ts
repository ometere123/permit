import { handle, reply } from "@/src/server/http";
import { orSaved } from "@/src/server/saved";
import { store } from "@/src/server/store";
import committed from "@/shared/receipt-key.json";

export const GET = handle(async () => reply(await orSaved(() => store("receiptKey", {}), () => committed)));
