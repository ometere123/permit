"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

const LINES = {
  connected: "The switchboard is connected to Inngest Cloud.",
  local: "This copy runs on a local Inngest dev server. Its runs are not in Inngest Cloud.",
  "not-configured": "The switchboard is not connected to Inngest, so applications cannot start.",
  unreachable: "Inngest Cloud is not answering, so applications may not start.",
} as const;

type Status = { connection: keyof typeof LINES; admitting?: boolean; closed?: "day" | "month" | null; onReserve?: boolean; ledger?: "answering" | "unreachable" };

const STILL_OPEN = "The exhibits, their receipts, the recording and the guide stay open.";

/** Why nothing new can start, when nothing can. */
function shut(status: Status) {
  if (status.ledger === "unreachable") return `The ledger is not answering, so applications cannot be filed. ${STILL_OPEN}`;
  if (status.closed === "day") return `Today’s public allowance is spent. It refills at 00:00 UTC. ${STILL_OPEN}`;
  if (status.closed === "month") return `This month’s free execution allowance is spent. ${STILL_OPEN}`;
  if (status.onReserve) return "Today’s general allowance is spent. A reserve is kept for first-time visitors: one application each.";
  return null;
}

/** Says where the workflow actually runs. With `onlyFaults`, silent when well. */
export function ConnectionLine({ onlyFaults = false }: { onlyFaults?: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let live = true;
    api<Status>("/api/status")
      .then((next) => live && setStatus(next))
      .catch(() => live && setStatus({ connection: "unreachable" }));
    return () => {
      live = false;
    };
  }, []);

  if (!status) return null;
  const { connection } = status;
  const closed = shut(status);
  const quiet = onlyFaults && (connection === "connected" || connection === "local");
  if (quiet && !closed) return null;
  return (
    <>
      {quiet ? null : (
        <p className="connection" data-connection={connection} role="status">
          {LINES[connection]}
        </p>
      )}
      {closed ? (
        <p className="connection" data-connection={status.onReserve ? "local" : "unreachable"} role="status">
          {closed}
        </p>
      ) : null}
    </>
  );
}
