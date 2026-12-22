import { canonical, sha256 } from "./canonical";
import type { SignedReceipt } from "./contract";

export const RECEIPT_VERSION = "permit.receipt.v1";

export const PROVENANCE_WARNING =
  "Offline checks prove the receipt is unaltered and was signed by this Department's key. " +
  "They cannot prove that the listed runs happened in Inngest Cloud; compare the run IDs there.";

export const RECEIPT_LIMITS = [
  "The lamp is virtual. Nothing physical was switched.",
  "Notices are written by deterministic templates. No language model is used.",
  "Priority and throttling order runs that are waiting; a lone case never has to wait.",
  PROVENANCE_WARNING,
];

export type ReceiptCheck = { id: string; passed: boolean; detail: string };
export type ReceiptReport = { valid: boolean; checks: ReceiptCheck[]; warning: string };

const hexBytes = (hex: string) =>
  Uint8Array.from(hex.match(/.{2}/g) ?? [], (pair) => Number.parseInt(pair, 16));

type Body = {
  version?: string;
  requestId?: string;
  status?: string;
  scope?: { sessionRef?: string; lampId?: string };
  form?: { reason?: string; hash?: string; requestId?: string; lampId?: string; expectedVersion?: number; draftId?: string; draftRevision?: number; priority?: string; action?: string };
  effect?: { requestId?: string; lampId?: string; beforeVersion?: number; afterVersion?: number } | null;
  effectCount?: number;
  departments?: Array<{ dept: string; outcome: string; batchId: string | null }>;
  approval?: { approvedAt?: number | null };
  cancellation?: { cancelledAt?: number | null };
};

/**
 * Verifies a downloaded receipt with nothing but the Department's public key.
 * `expect` pins the scope: a genuine receipt for another case still fails.
 */
export async function verifyReceipt(
  signed: SignedReceipt,
  publicKey: JsonWebKey,
  expect: { requestId?: string; lampId?: string } = {},
): Promise<ReceiptReport> {
  const checks: ReceiptCheck[] = [];
  const add = (id: string, passed: boolean, detail: string) => checks.push({ id, passed, detail });
  const body = (signed?.receipt ?? {}) as Body;

  add("version", body.version === RECEIPT_VERSION, `Receipt version ${body.version ?? "missing"}.`);
  const digest = await sha256(canonical(signed?.receipt ?? null));
  add("digest", digest === signed?.digest, digest === signed?.digest ? "Contents match their digest." : "Contents were altered after issue.");

  let signatureOk = false;
  try {
    const key = await crypto.subtle.importKey("jwk", publicKey, { name: "Ed25519" }, false, ["verify"]);
    signatureOk = await crypto.subtle.verify("Ed25519", key, hexBytes(signed.signature), new TextEncoder().encode(digest));
  } catch {
    signatureOk = false;
  }
  add("signature", signatureOk, signatureOk ? "Signed by the Department's published key." : "Signature does not verify.");

  const form = body.form;
  const sealed = form
    ? await sha256(
        canonical({
          requestId: form.requestId,
          lampId: form.lampId,
          expectedVersion: form.expectedVersion,
          draftId: form.draftId,
          draftRevision: form.draftRevision,
          reason: form.reason,
          priority: form.priority,
          action: form.action,
        }),
      )
    : "";
  add("form-seal", sealed === form?.hash && form?.requestId === body.requestId, "The application matches the hash it was filed under.");

  const effect = body.effect ?? null;
  const count = body.effectCount ?? -1;
  add("effect-count", count === (effect ? 1 : 0), `${count} lamp effect(s) recorded.`);
  if (effect) {
    add(
      "effect-consistency",
      body.status === "COMPLETED" &&
        effect.requestId === body.requestId &&
        effect.lampId === body.scope?.lampId &&
        effect.beforeVersion === form?.expectedVersion &&
        effect.afterVersion === (effect.beforeVersion ?? 0) + 1 &&
        Boolean(body.approval?.approvedAt) &&
        !body.cancellation?.cancelledAt &&
        (body.departments ?? []).filter((d) => d.outcome === "PASSED" && d.batchId).length === 4,
      "The switch-off follows one approval, four reconciled departments and no withdrawal.",
    );
  } else {
    add("effect-consistency", body.status !== "COMPLETED", `No switch-off, and the verdict is ${body.status}.`);
  }

  if (expect.requestId) add("scope-case", body.requestId === expect.requestId, `Expected case ${expect.requestId}.`);
  if (expect.lampId) add("scope-lamp", body.scope?.lampId === expect.lampId, `Expected lamp ${expect.lampId}.`);

  return { valid: checks.every((c) => c.passed), checks, warning: PROVENANCE_WARNING };
}
