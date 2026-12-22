"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

const LINES = {
  connected: "The switchboard is connected to Inngest Cloud.",
  local: "This copy runs on a local Inngest dev server. Its runs are not in Inngest Cloud.",
  "not-configured": "The switchboard is not connected to Inngest, so applications cannot start.",
  unreachable: "Inngest Cloud is not answering, so applications may not start.",
} as const;

/** Says where the workflow actually runs. With `onlyFaults`, silent when well. */
export function ConnectionLine({ onlyFaults = false }: { onlyFaults?: boolean }) {
  const [connection, setConnection] = useState<keyof typeof LINES | null>(null);

  useEffect(() => {
    let live = true;
    api<{ connection: keyof typeof LINES }>("/api/status")
      .then((status) => live && setConnection(status.connection))
      .catch(() => live && setConnection("unreachable"));
    return () => {
      live = false;
    };
  }, []);

  if (!connection) return null;
  if (onlyFaults && (connection === "connected" || connection === "local")) return null;
  return (
    <p className="connection" data-connection={connection} role="status">
      {LINES[connection]}
    </p>
  );
}
