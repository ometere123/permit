"use client";

import { useEffect, useRef, useState } from "react";
import { PRIMITIVES, type PrimitiveId, type PrimitiveProof } from "@/shared/primitives";
import { Bulb } from "./bulb";
import { DossierDialog } from "./dossier-dialog";
import { thunk } from "./sound";

export const SEAL_NAMES: Record<PrimitiveId, string> = {
  "durable-steps": "STEPS",
  "fail-fast": "REFUSAL",
  invoke: "INVOKE",
  "wait-for-event": "WAIT",
  "sleep-and-cancel": "SLEEP",
  "concurrency-keys": "KEYS",
  throttling: "THROTTLE",
  debounce: "DEBOUNCE",
  "fan-out": "FAN-OUT",
  priority: "PRIORITY",
  batching: "BATCH",
  "agent-evals": "EVALS",
};

/**
 * The lamp and its twelve procedures. A seal is inked only when the record shows
 * that procedure actually ran for this case.
 */
export function SealRing({ on, proofs }: { on: boolean; proofs?: PrimitiveProof[] }) {
  const observed = new Set(proofs?.filter((p) => p.observed).map((p) => p.id));
  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<PrimitiveId | null>(null);
  // A plain string, so the effect runs only when the inked set changes.
  const inked = proofs ? [...observed].join(",") : null;

  useEffect(() => {
    if (inked === null) return;
    const now = inked ? inked.split(",") : [];
    // Seals already inked when the page opens do not stamp again.
    const added = known.current ? now.filter((id) => !known.current!.has(id)) : [];
    known.current = new Set(now);
    if (!added.length) return;
    const timer = setTimeout(() => {
      setFresh(new Set(added));
      thunk();
    }, 0);
    return () => clearTimeout(timer);
  }, [inked]);

  return (
    <figure className="ring">
      <svg viewBox="0 0 600 600" className="ring-seals" role="group" aria-label="The twelve procedures. Each seal opens its file.">
        <circle cx="300" cy="300" r="238" className="ring-track" aria-hidden="true" />
        {PRIMITIVES.map((p, i) => {
          const angle = ((i * 30 - 90) * Math.PI) / 180;
          const x = Math.round((300 + 238 * Math.cos(angle)) * 10) / 10;
          const y = Math.round((300 + 238 * Math.sin(angle)) * 10) / 10;
          return (
            <g
              key={p.id}
              transform={`translate(${x} ${y})`}
              className="seal-button"
              role="button"
              tabIndex={0}
              aria-label={`${p.day}. ${p.name}${proofs ? (observed.has(p.id) ? ", recorded" : ", not recorded") : ""}: open its file`}
              aria-haspopup="dialog"
              onClick={() => setOpen(p.id)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                setOpen(p.id);
              }}
            >
              <g className="seal" data-inked={observed.has(p.id)} data-fresh={fresh.has(p.id)} style={{ rotate: `${((i * 47) % 17) - 8}deg` }}>
                <circle r="48" />
                <circle r="41" className="seal-inner" />
                <text y="-9" className="seal-number">{p.day}</text>
                <text y="15" className="seal-name">{SEAL_NAMES[p.id]}</text>
              </g>
            </g>
          );
        })}
      </svg>
      <div className="ring-bulb">
        <Bulb on={on} />
      </div>
      {open ? <DossierDialog id={open} proof={proofs?.find((x) => x.id === open)} onClose={() => setOpen(null)} /> : null}
      <figcaption className="sr-only">
        {proofs ? `${observed.size} of 12 procedures recorded.` : "Twelve procedures stand between you and this switch."}
      </figcaption>
    </figure>
  );
}
