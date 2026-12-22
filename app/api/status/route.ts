import { handle, reply } from "@/src/server/http";
import { InngestApiError, inngestApi } from "@/src/server/inngest-api";
import { store } from "@/src/server/store";

type Connection = "connected" | "unreachable" | "not-configured" | "local";

let cached: { at: number; connection: Connection; usage?: { executions: number; limit: number } } | null = null;

/** Asks Inngest itself; "connected" is never assumed from configuration. */
async function probe() {
  if (process.env.INNGEST_DEV) return { connection: "local" as const };
  if (!process.env.INNGEST_SIGNING_KEY || !process.env.INNGEST_EVENT_KEY) return { connection: "not-configured" as const };
  if (cached && Date.now() - cached.at < 60_000) return { connection: cached.connection };
  try {
    const account = await inngestApi<{ executions: string; executionsLimit: string }>("/account/usage", 2);
    cached = { at: Date.now(), connection: "connected" };
    return { connection: cached.connection, usage: { executions: Number(account.executions), limit: Number(account.executionsLimit) } };
  } catch (error) {
    // Being told to slow down is still an answer from Inngest.
    const busy = error instanceof InngestApiError && error.status === 429;
    cached = { at: Date.now(), connection: busy ? "connected" : "unreachable" };
    return { connection: cached.connection };
  }
}

/** Honest health: what the ledger holds and whether Inngest answers. */
export const GET = handle(async () => {
  const { connection, usage } = await probe();
  const health = await store("health", { usage });
  return reply({ ...health, connection, revision: process.env.VERCEL_GIT_COMMIT_SHA ?? null });
});
