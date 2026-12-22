import { describe, expect, it } from "vitest";
import { type JournalEntry, PRIMITIVES, provePrimitives } from "../../shared/primitives";

const entry = (stepId: string, status: "ok" | "failed" = "ok", runId = "run-1"): JournalEntry => ({
  seq: 1, runId, functionId: "f", stepId, attempt: 0, status, eventId: null, detail: null, observedAt: 0,
});

describe("primitive evidence", () => {
  it("names all twelve, once each", () => {
    expect(new Set(PRIMITIVES.map((p) => p.id)).size).toBe(12);
    expect(PRIMITIVES.map((p) => p.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("reports nothing as run without a record", () => {
    const proofs = provePrimitives({ journal: [], priority: "urgent", previewRunId: null, batchRunIds: [] });
    expect(proofs).toHaveLength(12);
    expect(proofs.filter((p) => p.observed)).toEqual([]);
    expect(proofs.every((p) => p.note.startsWith("Not run"))).toBe(true);
  });

  it("counts fail-fast only from a refused validation", () => {
    const run = (journal: JournalEntry[]) =>
      provePrimitives({ journal, priority: "routine", previewRunId: null, batchRunIds: [] }).find((p) => p.id === "fail-fast")!.observed;
    expect(run([entry("record-application")])).toBe(false);
    expect(run([entry("record-application", "failed")])).toBe(true);
  });
});
