import "server-only";
import { store } from "@/src/server/store";

export type Entry = { requestId: string; functionId: string; runId: string; attempt: number; eventId?: string | null };

export const file = (
  entry: Entry,
  stepId: string,
  status: "ok" | "failed",
  detail: Record<string, unknown> | null = null,
) => store("journal", { ...entry, stepId, status, detail });

/**
 * Runs a step's work and records what was observed: once when it succeeds, or
 * once per failed attempt. Call it inside `step.run`.
 */
export async function observed<T>(
  entry: Entry,
  stepId: string,
  work: () => Promise<T>,
  describe: (result: T) => Record<string, unknown> | null = () => null,
): Promise<T> {
  try {
    const result = await work();
    await file(entry, stepId, "ok", describe(result));
    return result;
  } catch (error) {
    const { name, message } = error as Error;
    await file(entry, stepId, "failed", { error: name, message: message.slice(0, 200) });
    throw error;
  }
}

export const pause = (millis: number) => new Promise((resolve) => setTimeout(resolve, millis));
