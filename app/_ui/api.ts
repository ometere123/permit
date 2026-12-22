"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "The Department cannot be reached. Check your connection.");
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || data === null) throw new ApiError(res.status, data?.error ?? "The Department did not answer.");
  return data;
}

/**
 * Re-reads a record until `settled` says it has stopped changing. Everything the
 * pages animate comes from these reads.
 */
export function useRecord<T>(path: string | null, settled: (data: T) => boolean, every = 1200) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [round, setRound] = useState(0);
  const done = useRef(settled);
  useEffect(() => {
    done.current = settled;
  });

  useEffect(() => {
    if (!path) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const read = async () => {
      try {
        const next = await api<T>(path);
        if (stopped) return;
        failures = 0;
        setData(next);
        setError(null);
        if (!done.current(next)) timer = setTimeout(read, every);
      } catch (e) {
        if (stopped) return;
        const problem = e as ApiError;
        setError(problem);
        failures += 1;
        // A refusal will not change by asking again; an outage might.
        if ((problem.status === 0 || problem.status >= 500) && failures < 20) timer = setTimeout(read, every * Math.min(failures, 5));
      }
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [path, every, round]);

  const refresh = useCallback(() => setRound((n) => n + 1), []);
  return { data, error, refresh };
}
