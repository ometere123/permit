import type { DrillView } from "@/shared/contract";

const TITLES: Record<DrillView["kind"], string> = {
  "debounce-burst": "Type furiously",
  "queue-priority": "Jump the queue",
  "batch-flood": "Flood the stamp ledger",
  "notice-bench": "Examine both notice writers",
  "replay-filing": "File the same form twice more",
};

const Summary = ({ drill }: { drill: DrillView }) => {
  const marks = drill.marks;
  if (drill.kind === "replay-filing") {
    return <p>Two copies of the filing event were sent. Open the case: its record still shows a single case run.</p>;
  }
  if (!marks.length) return <p role="status">Waiting for the runs to report…</p>;

  if (drill.kind === "debounce-burst") {
    const last = marks[marks.length - 1]!.detail;
    return (
      <p>
        6 edits sent, <strong>{marks.length} preview run{marks.length === 1 ? "" : "s"}</strong>. It read revision {String(last.revision)}: “
        {String(last.reason)}”.
      </p>
    );
  }
  if (drill.kind === "queue-priority") {
    const first = marks[0]!.startedAt;
    return (
      <>
        <p>{marks.length} of 6 measured, in this order:</p>
        <ol className="timeline">
          {marks.map((m) => (
            <li key={m.label} data-urgent={m.detail.priority === "urgent"}>
              <span>{m.label}</span>
              <span className="mono">+{((m.startedAt - first) / 1000).toFixed(1)}s</span>
            </li>
          ))}
        </ol>
      </>
    );
  }
  if (drill.kind === "batch-flood") {
    return (
      <>
        <p>
          {marks.length} of 12 stamps recorded in <strong>{drill.batches.length} batch run{drill.batches.length === 1 ? "" : "s"}</strong>.
        </p>
        <ul className="batches">
          {drill.batches.map((b) => (
            <li key={b.id}>
              <strong>{b.eventCount}</strong> events · <span className="mono">{b.id.slice(-8)}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  const writers = ["gazette", "telegram"].map((name) => {
    const own = marks.filter((m) => m.detail.variant === name);
    return {
      name,
      total: own.length,
      exact: own.filter((m) => m.detail.accuracy === 1).length,
      fits: own.filter((m) => m.detail.fitsLedger === 1).length,
    };
  });
  return (
    <div className="scroll">
      <ul>
        {writers.map((w) => (
          <li key={w.name}>
            <strong>{w.name}</strong>: every check passed on {w.exact} of {w.total}; fits the ledger’s line on {w.fits} of {w.total}.
          </li>
        ))}
      </ul>
      <table>
        <thead>
          <tr>
            <th scope="col">Case : writer</th>
            <th scope="col">Accuracy</th>
            <th scope="col">Fits the ledger</th>
            <th scope="col">Failed checks</th>
          </tr>
        </thead>
        <tbody>
          {[...marks].sort((a, b) => a.label.localeCompare(b.label)).map((m) => (
            <tr key={m.label}>
              <th scope="row">{m.label}</th>
              <td>{Math.round((m.detail.accuracy as number) * 100)}%</td>
              <td>{m.detail.fitsLedger === 1 ? "yes" : "no"}</td>
              <td>{(m.detail.failed as string[]).join(", ") || "none"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export function DrillResult({ drill }: { drill: DrillView }) {
  return (
    <article className="paper drill-result">
      <header>
        <h3>{TITLES[drill.kind]}</h3>
        <span className="mono">{drill.id.slice(-8)}</span>
      </header>
      <Summary drill={drill} />
      {drill.marks.length ? (
        <p className="hint">Run IDs: {[...new Set(drill.marks.map((m) => m.runId.slice(-8)))].join(" · ")}</p>
      ) : null}
    </article>
  );
}
