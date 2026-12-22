"use client";

import { useEffect, useRef, useState } from "react";
import type { CaseView } from "@/shared/contract";
import { finished } from "./procedure";

export type Away = { seconds: number; steps: number; over: boolean };

/** How long the page was shut before we bother saying so. */
const GONE_MS = 8_000;

const read = (key: string): { at: number; seq: number; over: boolean } | null => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

/**
 * What the workflow did while nobody was looking: the record's entries that are
 * newer than the last one this browser showed. Only the owner's own cases.
 */
export function useAway(view: CaseView | null, mine: boolean) {
  const [away, setAway] = useState<Away | null>(null);
  const looked = useRef(false);

  useEffect(() => {
    if (!view || !mine) return;
    const key = `permit:seen:${view.id}`;
    const seq = view.journal.at(-1)?.seq ?? 0;
    const before = looked.current ? null : read(key);
    looked.current = true;
    if (document.visibilityState === "visible") window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), seq, over: finished(view) }));
    if (!before || before.over || Date.now() - before.at < GONE_MS) return;
    const steps = view.journal.filter((e) => e.seq > before.seq).length;
    if (!steps) return;
    const timer = setTimeout(() => setAway({ seconds: Math.round((Date.now() - before.at) / 1000), steps, over: finished(view) }), 0);
    return () => clearTimeout(timer);
  }, [view, mine]);

  return away;
}
