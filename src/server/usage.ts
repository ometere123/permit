import "server-only";
import { InngestApiError, inngestApi } from "./inngest-api";
import { store } from "./store";

export type Connection = "connected" | "unreachable" | "not-configured" | "local";
type Reading = { connection: Connection; usage?: { executions: number; limit: number } };

let cached: (Reading & { at: number }) | null = null;

/** Asks Inngest itself; "connected" is never assumed from configuration. */
export async function probe(): Promise<Reading> {
  if (process.env.INNGEST_DEV) return { connection: "local" };
  if (!process.env.INNGEST_SIGNING_KEY || !process.env.INNGEST_EVENT_KEY) return { connection: "not-configured" };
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

/**
 * Tells the ledger what Inngest has counted, so its monthly cutoff stays current
 * even when nobody is looking at a status line. Failure is harmless: the ledger
 * goes on counting what it admits.
 */
export async function reportUsage() {
  try {
    const { usage } = await probe();
    if (usage) await store("health", { usage });
  } catch (error) {
    console.warn("usage not reported", (error as Error).message);
  }
}
