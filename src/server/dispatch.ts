/**
 * The seam between the ledger and Inngest. The ledger is written first, so a
 * send that is not confirmed never undoes anything: it is tried again, under
 * ids that make a repeat harmless, and again when the owner comes back to the
 * case. "Not confirmed" is not "not delivered": Inngest may well have it.
 */
import "server-only";
import { inngest } from "@/src/inngest/client";
import { caseCancelled, caseRequested } from "@/src/inngest/events";
import type { CaseView } from "@/shared/contract";
import { TIMINGS } from "@/shared/domain";
import { store } from "./store";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Three attempts. False means nobody confirmed it. */
export async function persist(work: () => Promise<unknown>, tries = 3): Promise<boolean> {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      await work();
      return true;
    } catch (error) {
      console.warn("Inngest did not confirm:", (error as Error).message);
      if (attempt < tries) await pause(250 * attempt);
    }
  }
  return false;
}

export const deliver = (event: Parameters<typeof inngest.send>[0]) => persist(() => inngest.send(event));

/** Long enough that a run which did receive its event has recorded something. */
const STRANDED_AFTER_MS = 12_000;
const RETRY_EVERY_MS = 20_000;
/** A cancellation older than this no longer has a run to stop. */
const CANCEL_GIVE_UP_MS = 600_000;

const tried = new Map<string, number>();
const due = (key: string, now: number) => {
  if (now - (tried.get(key) ?? 0) < RETRY_EVERY_MS) return false;
  if (tried.size > 500) tried.clear();
  tried.set(key, now);
  return true;
};

/**
 * Compares a case's own record with what should have followed from it, and sends
 * what appears to be missing. A second delivery cannot open a second run: the
 * case function is idempotent on the request id, and a withdrawal only matches a
 * run that is still going.
 */
export async function reconcile(view: CaseView, now = Date.now()) {
  const again = Math.floor(now / RETRY_EVERY_MS);

  if (view.status === "SUBMITTED" && view.journal.length === 0) {
    const age = now - view.createdAt;
    if (age > TIMINGS.caseDeadlineSeconds * 1000) {
      await store("dispatchFailed", { requestId: view.id, message: "The filing never reached Inngest, and the case ran past its deadline." });
    } else if (age > STRANDED_AFTER_MS && due(`case:${view.id}`, now)) {
      await deliver({
        ...caseRequested.create({ requestId: view.id, lampId: view.lamp.id, priority: view.priority }),
        id: `case:${view.id}:again:${again}`,
      });
    }
  }

  const unheeded = view.status === "CANCELED" && view.journal.length > 0 && !view.journal.some((e) => e.stepId === "cancellation-observed");
  const since = now - (view.cancelledAt ?? now);
  if (unheeded && since > STRANDED_AFTER_MS && since < CANCEL_GIVE_UP_MS && due(`cancel:${view.id}`, now)) {
    await deliver({ ...caseCancelled.create({ requestId: view.id }), id: `cancel:${view.id}:again:${again}` });
  }
}
