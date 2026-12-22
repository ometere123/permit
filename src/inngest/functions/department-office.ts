import type { Department } from "@/shared/domain";
import { store } from "@/src/server/store";
import { inngest } from "../client";
import { attestationStamped, departmentRequested } from "../events";
import { type Entry, file, observed } from "../journal";

type Brief = Awaited<ReturnType<typeof store<"departmentBrief">>>;

/** Each department checks something real against the ledger. */
const CHECKS: Record<Department, (brief: Brief) => [passed: boolean, evidence: string]> = {
  seal: (b) => [b.formHash === b.recomputedHash, `Form seal ${b.recomputedHash.slice(0, 12)}… ${b.formHash === b.recomputedHash ? "matches" : "does not match"} the filed hash.`],
  energy: (b) => [b.lampState === "ON" && b.lampVersion === b.expectedVersion, `Lamp is ${b.lampState} at version ${b.lampVersion}; the form expects version ${b.expectedVersion}.`],
  paper: (b) => {
    const words = b.reason.trim().split(/\s+/).filter(Boolean).length;
    return [words > 0 && b.reason.length <= 200, `${words} word(s), ${b.reason.length} of 200 characters used.`];
  },
  clerk: (b) => [b.approvedAt !== null, b.approvedAt ? `Countersigned at ${new Date(b.approvedAt).toISOString()}.` : "No countersignature on file."],
};

export const departmentOffice = inngest.createFunction(
  { id: "department-office", name: "Department office", triggers: [departmentRequested], retries: 3 },
  async ({ event, step, runId, attempt }) => {
    const { requestId, dept, recall } = event.data;
    const entry: Entry = { requestId, runId, attempt, functionId: "department-office", eventId: event.id ?? null };

    const filed = await step.run(`attest-${dept}`, async () => {
      const brief = await store("departmentBrief", { requestId, dept });
      if (!brief.active) return null;
      // Declared drills: one department's first file goes astray, or a
      // department never answers at all.
      const lost = dept === "paper" && !recall && brief.fixtures.includes("lost-department");
      const absent = dept === "energy" && brief.fixtures.includes("absent-department");
      if (lost || absent) {
        await file(entry, `misfile-${dept}`, "ok", { note: "The file went into the wrong drawer (requested drill)." });
        return null;
      }
      const attestationId = `${requestId}:${dept}`;
      return observed(
        entry,
        `attest-${dept}`,
        async () => {
          const [passed, evidence] = CHECKS[dept](brief);
          await store("attest", { requestId, dept, attestationId, eventId: event.id ?? "", runId, outcome: passed ? "PASSED" : "FAILED", evidence });
          return { attestationId, passed };
        },
        (r) => ({ passed: r.passed }),
      );
    });

    if (!filed) return { dept, filed: false };
    await step.sendEvent("send-stamp-to-ledger", {
      ...attestationStamped.create({ requestId, attestationId: filed.attestationId }),
      id: `stamp:${filed.attestationId}`,
    });
    return { dept, filed: true };
  },
);
