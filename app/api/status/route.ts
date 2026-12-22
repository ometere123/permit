import { inngestApi } from "@/src/server/inngest-api";
import { handle, reply } from "@/src/server/http";
import { store } from "@/src/server/store";

let last = 0;

/** Honest health: what the ledger holds and what Inngest says has been used. */
export const GET = handle(async () => {
  let usage: { executions: number; limit: number } | undefined;
  if (!process.env.INNGEST_DEV && Date.now() - last > 60_000) {
    last = Date.now();
    try {
      const account = await inngestApi<{ executions: string; executionsLimit: string }>("/account/usage");
      usage = { executions: Number(account.executions), limit: Number(account.executionsLimit) };
    } catch {
      usage = undefined;
    }
  }
  const health = await store("health", { usage });
  return reply({
    ...health,
    environment: process.env.INNGEST_DEV ? "local-dev-server" : "inngest-cloud",
    revision: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  });
});
