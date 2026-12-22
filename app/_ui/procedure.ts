import type { CaseView } from "@/shared/contract";
import { TERMINAL_STATUSES } from "@/shared/domain";

export type StageState = "todo" | "active" | "done" | "failed";
export type Stage = { id: string; title: string; state: StageState; note: string };

export const finished = (view: CaseView) => (TERMINAL_STATUSES as readonly string[]).includes(view.status);

/** The procedure, read off the record. A stage is done only when its trace exists. */
export function procedure(view: CaseView): Stage[] {
  const ok = (step: string) => view.journal.find((e) => e.stepId === step && e.status === "ok");
  const failures = (step: string) => view.journal.filter((e) => e.stepId === step && e.status === "failed").length;
  const attested = view.departments.filter((d) => d.outcome === "PASSED").length;
  const jams = failures("press-stamp-ledger");
  const recalled = view.journal.some((e) => e.stepId === "recall-missing-departments");

  const raw: Array<[id: string, title: string, done: boolean, note: string, doneNote: string]> = [
    ["filed", "Form filed and sealed", true, "", `Seal ${view.formHash.slice(0, 16)}…`],
    ["validated", "Form validated", Boolean(ok("record-application")), "Checking the lamp, the reason and the seal.", "Valid. Proceed."],
    [
      "stamped",
      "Case file stamped",
      Boolean(ok("press-stamp-ledger")),
      jams ? `The stamp press jammed${jams > 1 ? ` ${jams} times` : ""}. Retrying.` : "Two stamps are required.",
      jams ? `The press jammed on try ${jams} and recovered on try ${jams + 1}. The first stamp was not repeated.` : "Stamped twice.",
    ],
    ["audited", "Photonic audit", Boolean(ok("measure-the-glow")), "One photometer serves the whole Department.", "The bulb was found to be glowing."],
    [
      "countersigned",
      "Countersignature",
      view.approval.approvedAt !== null,
      view.status === "WAITING_APPROVAL" ? "The run is paused, waiting for you." : "Your signature will be required.",
      "Countersigned by the applicant.",
    ],
    [
      "departments",
      "Four departments",
      attested === 4 && view.departments.every((d) => d.batchId),
      recalled ? `${attested} of 4 filed. A missing department has been recalled.` : `${attested} of 4 attestations filed.`,
      `All four filed, ledgered in ${view.batches.length} ${view.batches.length === 1 ? "batch" : "batches"}.`,
    ],
    ["cooled", "Cooling-off period", Boolean(ok("after-cooling-off")), "The case is asleep. You may still withdraw.", "No second thoughts were lodged."],
    [
      "graded",
      "Notice written and graded",
      view.notice !== null,
      "Two clerks compete; an experiment picks one.",
      view.notice ? `The ${view.notice.variant} clerk scored ${Math.round(view.notice.verdict.accuracy * 100)}%.` : "",
    ],
    ["lever", "Lever pulled", view.effect !== null, "One case per lamp may touch the lever.", "The lamp went off. Exactly once."],
  ];

  const over = finished(view);
  let blocked = false;
  return raw.map(([id, title, done, note, doneNote]): Stage => {
    if (done && !blocked) return { id, title, state: "done", note: doneNote };
    if (blocked) return { id, title, state: "todo", note: over ? "Never reached." : "Not yet." };
    blocked = true;
    if (!over) return { id, title, state: "active", note };
    return { id, title, state: "failed", note: view.statusReason ?? "The case ended here." };
  });
}
