import type { CaseView } from "@/shared/contract";
import { PRIMITIVES } from "@/shared/primitives";

const REPO = "https://github.com/ometere123/permit/blob/main/";
const time = (ms: number) => new Date(ms).toISOString().slice(11, 23);

/** For the technically inclined: the run IDs, steps and effect behind the theatre. */
export function TechnicalRecord({ view }: { view: CaseView }) {
  return (
    <details className="record">
      <summary>Technical record: run IDs, steps, the twelve primitives and the ledger effect</summary>

      <h3>The twelve</h3>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Primitive</th>
              <th scope="col">This case</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {view.primitives.map((proof) => {
              const p = PRIMITIVES.find((x) => x.id === proof.id)!;
              return (
                <tr key={p.id} data-observed={proof.observed}>
                  <th scope="row">
                    {p.day}. {p.name}
                    <span className="mono">{p.api}</span>
                  </th>
                  <td>
                    {proof.note}
                    {proof.runIds.length ? <span className="mono">{proof.runIds.map((r) => r.slice(-8)).join(" · ")}</span> : null}
                  </td>
                  <td>
                    <a href={`${REPO}${p.source}`}>{p.source.split("/").pop()}</a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h3>Ledger effect</h3>
      {view.effect ? (
        <p className="mono">
          {view.effect.lampId}: version {view.effect.beforeVersion} → {view.effect.afterVersion}, ON → {view.effect.resultingState} at{" "}
          {time(view.effect.committedAt)} UTC by run {view.effect.runId}
        </p>
      ) : (
        <p>None. The lamp was not changed by this case.</p>
      )}

      <h3>Workflow journal</h3>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">UTC</th>
              <th scope="col">Function</th>
              <th scope="col">Step</th>
              <th scope="col">Attempt</th>
              <th scope="col">Run</th>
            </tr>
          </thead>
          <tbody>
            {view.journal.map((e) => (
              <tr key={e.seq} data-failed={e.status === "failed"}>
                <td className="mono">{time(e.observedAt)}</td>
                <td>{e.functionId}</td>
                <td>
                  {e.stepId}
                  {e.status === "failed" ? " (failed)" : ""}
                </td>
                <td>{e.attempt + 1}</td>
                <td className="mono">{e.runId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Inngest’s own account of the runs</h3>
      {view.nativeRuns.length ? (
        <ul className="runs">
          {view.nativeRuns.map((run) => (
            <li key={run.runId}>
              <strong>{run.functionId}</strong> <span className="pill">{run.status}</span>
              <span className="mono">{run.runId}</span>
              <span className="hint">{run.spans.map((s) => s.name).join(" → ") || "no spans returned"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>Copied from Inngest after the case ends.</p>
      )}
    </details>
  );
}
