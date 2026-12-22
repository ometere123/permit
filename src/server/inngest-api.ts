import "server-only";
import type { NativeRun } from "@/shared/contract";

/** Inngest's own REST API, used to file what Inngest says happened. */
const base = () => {
  if (!process.env.INNGEST_DEV) return "https://api.inngest.com/v2";
  const dev = process.env.INNGEST_DEV.startsWith("http") ? process.env.INNGEST_DEV : "http://127.0.0.1:8288";
  return `${dev.replace(/\/$/, "")}/api/v2`;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class InngestApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`Inngest API ${status} for ${path}`);
  }
}

/** Inngest Cloud answers about one read every two seconds; go no faster. */
const PACE_MS = 2100;
let nextTurn = 0;
async function turn() {
  if (process.env.INNGEST_DEV) return;
  const wait = nextTurn - Date.now();
  nextTurn = Math.max(Date.now(), nextTurn) + PACE_MS;
  if (wait > 0) await sleep(wait);
}

export async function inngestApi<T>(path: string, tries = 1): Promise<T> {
  const headers: Record<string, string> = {};
  if (!process.env.INNGEST_DEV && process.env.INNGEST_SIGNING_KEY) {
    headers.authorization = `Bearer ${process.env.INNGEST_SIGNING_KEY}`;
  }
  for (let attempt = 1; ; attempt++) {
    await turn();
    const res = await fetch(`${base()}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (res.ok) return ((await res.json()) as { data: T }).data;
    if (res.status !== 429 || attempt >= tries) throw new InngestApiError(res.status, path);
    await sleep(PACE_MS * attempt);
  }
}

type Span = { name?: string; stepType?: string; stepOp?: string; status?: string; startedAt?: string; endedAt?: string; queuedAt?: string; children?: Span[] };

/** What Inngest says about a run's outcome. */
export async function runStatus(runId: string, functionId: string): Promise<NativeRun> {
  const run = await inngestApi<{ status?: string; queuedAt?: string; startedAt?: string; endedAt?: string }>(`/runs/${encodeURIComponent(runId)}`, 3);
  return {
    runId,
    functionId,
    status: run.status ?? "UNKNOWN",
    queuedAt: run.queuedAt ?? null,
    startedAt: run.startedAt ?? null,
    endedAt: run.endedAt ?? null,
    spans: [],
    capturedAt: Date.now(),
  };
}

/**
 * The run's step spans: names, states and times only. Inputs and outputs are
 * never copied out. Empty while Inngest is still writing the trace.
 */
export async function runSpans(runId: string): Promise<NativeRun["spans"]> {
  const trace = await inngestApi<{ rootSpan?: Span }>(`/runs/${encodeURIComponent(runId)}/trace`, 3);
  const spans: NativeRun["spans"] = [];
  const walk = (span: Span) => {
    if (span !== trace.rootSpan && span.name && span.name !== "executor.nonstep") {
      spans.push({
        name: span.name,
        type: span.stepType ?? span.stepOp ?? "span",
        status: span.status ?? "UNKNOWN",
        startedAt: span.startedAt ?? null,
        endedAt: span.endedAt ?? null,
      });
    }
    span.children?.forEach(walk);
  };
  if (trace.rootSpan) walk(trace.rootSpan);
  return spans.slice(0, 60);
}
