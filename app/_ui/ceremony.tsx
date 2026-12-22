"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { CaseView } from "@/shared/contract";
import { Bulb } from "./bulb";
import { lightsOut } from "./sound";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What it took, counted from this case's own record. Nothing here is estimated. */
export function effort(view: CaseView) {
  const runs = new Set(view.journal.map((e) => e.runId)).size;
  const retries = view.journal.filter((e) => e.status === "failed").length;
  const seconds = Math.max(1, Math.round(((view.completedAt ?? view.updatedAt) - view.createdAt) / 1000));
  return [
    ["Workflow runs on this file", String(runs), "0"],
    ["Recorded steps", String(view.journal.length), "0"],
    ["Departments consulted", String(view.departments.length), "0"],
    ["Countersignatures", view.approval.approvedAt ? "1" : "0", "0"],
    ["Procedures recorded", `${view.primitives.filter((p) => p.observed).length} of 12`, "0"],
    ...(retries ? [["Failed attempts, retried", plural(retries, "attempt"), "0"]] : []),
    ["Time taken", plural(seconds, "second"), "under one"],
    ["Writes that switched the bulb off", view.effect ? "1" : "0", "1"],
  ] as Array<[what: string, here: string, ordinary: string]>;
}

/** Lights out: the one moment the whole building is for. */
export function Ceremony({ view, receipt, onClose }: { view: CaseView; receipt: string | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current?.open) return;
    ref.current?.showModal();
    // Start at the top, with the bulb, not at the buttons under the table.
    ref.current?.focus();
    lightsOut();
  }, []);

  return (
    <dialog ref={ref} tabIndex={-1} className="ceremony" aria-labelledby="ceremony-title" onClose={onClose}>
      <div className="ceremony-bulb">
        <Bulb on={false} />
      </div>
      <p className="ceremony-stamp" aria-hidden="true">
        Extinguished
      </p>
      <h2 id="ceremony-title">Goodnight.</h2>
      <p>Case {view.caseNumber}. One virtual bulb, switched off exactly once.</p>
      <table>
        <thead>
          <tr>
            <th scope="col">What it took</th>
            <th scope="col">This Department</th>
            <th scope="col">A light switch</th>
          </tr>
        </thead>
        <tbody>
          {effort(view).map(([what, here, ordinary]) => (
            <tr key={what}>
              <th scope="row">{what}</th>
              <td>{here}</td>
              <td>{ordinary}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="ceremony-punch">Difference in darkness: none.</p>
      <p className="actions">
        {receipt ? (
          <Link className="button button-primary" href={receipt}>
            Read the signed receipt
          </Link>
        ) : null}
        <button type="button" className="button" onClick={() => ref.current?.close()}>
          Back to the case file
        </button>
      </p>
    </dialog>
  );
}
