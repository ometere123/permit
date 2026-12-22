"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApplyButton } from "@/app/_ui/apply-button";
import { api, useRecord } from "@/app/_ui/api";
import { Bulb } from "@/app/_ui/bulb";
import { STATUS_WORDS } from "@/app/_ui/status";
import { ConnectionLine } from "@/app/_ui/connection";
import type { DeskView, DraftView } from "@/shared/contract";
import { caseNumber, REASON_MAX } from "@/shared/domain";

/** At most one saved revision per this many milliseconds while typing. */
const SAVE_EVERY = 700;
const PREVIEW_GIVE_UP = 14_000;
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export function Desk({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [watch, setWatch] = useState(0);
  const { data: desk, error, refresh } = useRecord<DeskView>(
    `/api/session/${sessionId}?w=${watch}`,
    (d) => d.draft.previewRevision >= d.draft.revision || Date.now() - watch > PREVIEW_GIVE_UP,
  );
  const [draft, setDraft] = useState<DraftView | null>(null);
  const [text, setText] = useState("");
  const [priority, setPriority] = useState<"routine" | "urgent">("routine");
  const [problem, setProblem] = useState<string | null>(null);
  const [filing, setFiling] = useState(false);
  const latest = useRef("");
  /** Names this submission, so a double press or a retry files only one case. */
  const submission = useRef<string | null>(null);
  const saved = useRef<DraftView | null>(null);
  const saving = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!desk) return;
    window.localStorage.setItem("permit:desk", desk.sessionId);
    window.dispatchEvent(new Event("permit:preference"));
    if (!saved.current) {
      saved.current = desk.draft;
      latest.current = desk.draft.reason;
      setText(desk.draft.reason);
    }
    // The clerk's reading arrives in the polled copy.
    if (desk.draft.revision >= saved.current.revision) {
      saved.current = desk.draft;
      setDraft(desk.draft);
    }
  }, [desk]);

  const save = async () => {
    if (saving.current) await saving.current;
    const from = saved.current;
    if (!from || latest.current === from.reason) return;
    saving.current = (async () => {
      try {
        const next = await api<DraftView>(`/api/drafts/${from.id}/edit`, {
          sessionId,
          revision: from.revision + 1,
          reason: latest.current,
        });
        saved.current = next;
        setDraft(next);
        setProblem(null);
        setWatch(Date.now());
      } catch (e) {
        setProblem((e as Error).message);
      }
    })();
    await saving.current;
    saving.current = null;
  };

  const type = (value: string) => {
    setText(value);
    latest.current = value;
    submission.current = null;
    timer.current ??= setTimeout(() => {
      timer.current = null;
      void save();
    }, SAVE_EVERY);
  };

  const file = async () => {
    setFiling(true);
    setProblem(null);
    try {
      await save();
      const filed = await api<{ requestId: string }>("/api/requests", {
        sessionId,
        revision: saved.current!.revision,
        priority,
        key: (submission.current ??= crypto.randomUUID()),
      });
      router.push(`/case/${filed.requestId}?desk=${sessionId}`);
    } catch (e) {
      setProblem((e as Error).message);
      setFiling(false);
      refresh();
    }
  };

  if (error && !desk) {
    return (
      <div className="notice-page">
        <h1>This desk is not available.</h1>
        <p>{error.message}</p>
        <ApplyButton fresh>Open a new desk</ApplyButton>
      </div>
    );
  }
  if (!desk) return <p className="loading" role="status">Finding your desk…</p>;

  const on = desk.lamp.state === "ON";
  const read = draft && draft.revision > 0 && draft.previewRevision === draft.revision;
  const waiting = draft && draft.reason.trim() && !read;

  return (
    <div className="desk room" data-lamp={desk.lamp.state}>
      <section className="desk-lamp" aria-labelledby="lamp-title">
        <h1 id="lamp-title">Your lamp is {on ? "on" : "off"}.</h1>
        <ConnectionLine onlyFaults />
        <div className="desk-bulb">
          <Bulb on={on} />
        </div>
        <p className="mono">
          {desk.lamp.id} · version {desk.lamp.version}
        </p>
        {!on ? <ApplyButton fresh>Get another lamp</ApplyButton> : null}
        <p className="hint">
          This desk stays in this browser until {new Date(desk.expiresAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.
          Cases carry on if you close the page. Clearing cookies loses the desk.
        </p>
      </section>

      <section className="paper" aria-labelledby="form-title">
        <header className="form-head">
          <span className="mono">Form DI-1</span>
          <h2 id="form-title">Application to extinguish</h2>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void file();
          }}
        >
          <label htmlFor="reason">State your reason for wanting darkness</label>
          <textarea
            id="reason"
            value={text}
            maxLength={REASON_MAX}
            rows={3}
            placeholder="I would like to sleep, please."
            onChange={(e) => type(e.target.value)}
            disabled={!on || desk.casesLeft === 0}
          />
          <p className="hint">
            {text.length}/{REASON_MAX} characters · {count(draft?.edits ?? 0, "revision")} sent · {count(draft?.previews ?? 0, "clerk reading")}
          </p>

          <div className="preview" aria-live="polite">
            <span className="mono">Preview Clerk</span>
            {read ? (
              <p className="typed">{draft.previewText}</p>
            ) : waiting ? (
              <p>Waiting for you to stop typing. The clerk reads only the final draft.</p>
            ) : (
              <p>Nothing to read yet.</p>
            )}
          </div>

          <fieldset>
            <legend>Which tray?</legend>
            <div className="choices">
              <label className="choice">
                <input type="radio" name="priority" checked={priority === "routine"} onChange={() => setPriority("routine")} />
                Routine
              </label>
              <label className="choice">
                <input type="radio" name="priority" checked={priority === "urgent"} onChange={() => setPriority("urgent")} />
                Urgent (there is a moth)
              </label>
            </div>
          </fieldset>

          <button type="submit" className="button button-primary" disabled={!on || !text.trim() || filing || desk.casesLeft === 0}>
            {filing ? "Filing…" : "File application"}
          </button>
          {problem ? <p role="alert" className="problem">{problem}</p> : null}
          {desk.casesLeft === 0 ? <p className="hint">This desk has filed its limit of cases. Open a new desk to file more.</p> : null}
        </form>
      </section>

      {desk.cases.length ? (
        <section className="cases" aria-labelledby="cases-title">
          <h2 id="cases-title">Cases on this desk</h2>
          <ul>
            {desk.cases.map((c) => (
              <li key={c.id}>
                <Link href={`/case/${c.id}?desk=${sessionId}`}>
                  <span className="mono">{caseNumber(c.id)}</span>
                  <span className="pill" data-tone={STATUS_WORDS[c.status].tone}>
                    {STATUS_WORDS[c.status].label}
                  </span>
                  <span className="hint">{c.fixtures.join(", ") || "standard"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
