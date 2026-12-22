"use client";

import Link from "next/link";
import { useRecord } from "@/app/_ui/api";
import { STATUS_WORDS } from "@/app/_ui/status";
import type { Exhibit } from "@/shared/contract";
import { SavedCopy } from "@/app/_ui/saved-copy";

/** Finished cases the Department has published: real runs, redacted, no desk needed. */
export default function Exhibits() {
  const { data, error } = useRecord<Exhibit[]>("/api/exhibits", () => true);
  return (
    <div className="exhibits">
      <h1>Public exhibits</h1>
      <p className="lede">Real cases from the live system, with session details removed. Nothing here is staged or replayed.</p>
      {data?.[0]?.savedAt ? <SavedCopy at={data[0].savedAt} /> : null}
      {error ? <p role="alert" className="problem">{error.message}</p> : null}
      {!data && !error ? <p role="status">Opening the cabinet…</p> : null}
      {data && data.length === 0 ? <p>No cases have been published yet.</p> : null}
      <ul className="drills">
        {data?.map((e) => (
          <li key={e.id} className="paper">
            <span className="pill" data-tone={STATUS_WORDS[e.status].tone}>{STATUS_WORDS[e.status].label}</span>
            <h2>{e.title}</h2>
            <p className="hint">
              {new Date(e.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC · {e.observed} of 12 procedures recorded
            </p>
            <p className="actions">
              <Link className="button" href={`/exhibits/${e.id}`}>Case file</Link>
              <Link className="button" href={`/receipt/${e.id}`}>Receipt</Link>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
