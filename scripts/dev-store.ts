/** `npm run dev:store` — the ledger on http://127.0.0.1:8787 */
import { startLocalStore } from "./lib/local-store";

const { url } = await startLocalStore({ port: 8787, persist: ".local/d1" });
console.log(`PERMIT ledger (local D1) on ${url}`);
