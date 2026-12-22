"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { PRIMITIVES, type PrimitiveId, type PrimitiveProof } from "@/shared/primitives";
import { DOSSIERS } from "./dossier";
import { useDesk } from "./use-desk";

const REPO = "https://github.com/ometere123/permit/blob/main/";
const never = () => () => {};

/** One procedure's file: what it does, the line that configures it, and how to make it happen. */
export function DossierDialog({ id, proof, onClose }: { id: PrimitiveId; proof?: PrimitiveProof; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const desk = useDesk();
  const client = useSyncExternalStore(never, () => true, () => false);
  const p = PRIMITIVES.find((x) => x.id === id)!;
  const file = DOSSIERS[id];

  useEffect(() => {
    if (client && !ref.current?.open) ref.current?.showModal();
  }, [client, id]);

  return (
    <dialog ref={ref} className="dossier paper" aria-labelledby="dossier-title" onClose={onClose}>
      <p className="mono">
        Procedure {p.day} of 12 · {p.department}
      </p>
      <h2 id="dossier-title">
        {p.name} <span className="mono">{p.api}</span>
      </h2>
      <p>{file.role}</p>
      <pre tabIndex={0} aria-label={`Configuration of ${p.name}`}>{file.code.join("\n")}</pre>
      {proof ? (
        <p>
          <strong>{proof.observed ? "On this case: " : "Not on this case. "}</strong>
          {proof.note.replace(/^Not run: /, "")}
          {proof.runIds.length ? <span className="mono"> Run {proof.runIds.map((r) => r.slice(-8)).join(", ")}</span> : null}
        </p>
      ) : null}
      <p>
        <strong>When it goes wrong: </strong>
        {file.fails}
      </p>
      <p>
        <strong>{file.seen === "every" ? "Every completed application passes through it. " : "An ordinary application never triggers it. "}</strong>
        {file.provoke}
      </p>
      <p className="actions">
        <button type="button" className="button button-primary" onClick={() => ref.current?.close()}>
          Close the file
        </button>
        {desk ? (
          <Link className="button" href={`/control/${desk}`}>
            Stress desk
          </Link>
        ) : null}
        <a href={`${REPO}${file.file}`}>Source</a>
        <a href={p.docs}>Inngest docs</a>
      </p>
    </dialog>
  );
}
