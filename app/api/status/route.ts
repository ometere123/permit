import { handle, reply } from "@/src/server/http";
import { store } from "@/src/server/store";
import { probe } from "@/src/server/usage";

/** Honest health: what the ledger holds and whether Inngest answers. */
export const GET = handle(async () => {
  const { connection, usage } = await probe();
  const revision = process.env.VERCEL_GIT_COMMIT_SHA ?? null;
  try {
    const health = await store("health", { usage });
    return reply({ ...health, ledger: "answering", connection, revision });
  } catch (error) {
    console.error("ledger health", (error as Error).message);
    return reply({ ledger: "unreachable", admitting: false, closed: null, connection, revision });
  }
});
