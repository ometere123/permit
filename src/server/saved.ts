import "server-only";
import type { CaseView, Exhibit, SignedReceipt } from "@/shared/contract";
import { StoreRequestError } from "@/shared/store-client";
import snapshot from "@/shared/snapshot.json";

/**
 * A committed copy of the public exhibits, served only when the live ledger
 * cannot answer. Receipts in it carry the ledger's own signature, so they
 * verify exactly as the live ones do.
 */
const saved = snapshot as unknown as {
  capturedAt: number;
  exhibits: Exhibit[];
  views: Record<string, CaseView>;
  receipts: Record<string, SignedReceipt>;
};

/** A refusal is an answer; only an outage or a spent quota is not. */
const isOutage = (error: unknown) => !(error instanceof StoreRequestError) || error.status >= 500 || error.status === 429;

export async function orSaved<T>(live: () => Promise<T>, copy: () => T | undefined): Promise<T> {
  try {
    return await live();
  } catch (error) {
    const fallback = isOutage(error) ? copy() : undefined;
    if (fallback === undefined) throw error;
    console.warn("serving the saved copy:", (error as Error).message);
    return fallback;
  }
}

export const savedExhibits = () => (saved.exhibits.length ? saved.exhibits.map((e) => ({ ...e, savedAt: saved.capturedAt })) : undefined);
export const savedView = (id: string) => (saved.views[id] ? { ...saved.views[id], savedAt: saved.capturedAt } : undefined);
export const savedReceipt = (id: string) => saved.receipts[id];
