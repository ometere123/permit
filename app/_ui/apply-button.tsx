"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

/** Opens a new desk: a guest session with its own lamp, switched on. */
export function ApplyButton({
  children = "Apply to switch it off",
  fresh = false,
  to = "desk",
  quiet = false,
}: {
  children?: string;
  fresh?: boolean;
  to?: "desk" | "control";
  quiet?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const existing = window.localStorage.getItem("permit:desk");
      if (existing && !fresh) {
        const desk = await api(`/api/session/${existing}`).then(() => existing, () => null);
        if (desk) return router.push(`/desk/${desk}`);
      }
      const session = await api<{ sessionId: string }>("/api/session", {});
      window.localStorage.setItem("permit:desk", session.sessionId);
      window.dispatchEvent(new Event("permit:preference"));
      // The stress desk looks the same on a new desk, so it is told to say so.
      router.push(`/${to}/${session.sessionId}${to === "control" ? "?fresh=1" : ""}`);
      // Same page, new desk: the button stays mounted on the way there.
      setBusy(false);
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <span className="apply">
      <button type="button" className={quiet ? "button" : "button button-primary"} onClick={open} disabled={busy}>
        {busy ? "Fetching you a desk…" : children}
      </button>
      {problem ? (
        <span role="alert" className="problem">
          {problem} <Link href="/exhibits">Read a finished case</Link> or <a href="/demo/permit-demo.mp4">watch the recording</a>.
        </span>
      ) : null}
    </span>
  );
}
