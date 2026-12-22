import "server-only";
import type { NativeRun } from "@/shared/contract";

/** Inngest's own REST API, used to file what Inngest says happened. */
const base = () => {
  if (!process.env.INNGEST_DEV) return "https://api.inngest.com/v2";
  const dev = process.env.INNGEST_DEV.startsWith("http") ? process.env.INNGEST_DEV : "http://127.0.0.1:8288";
  return `${dev.replace(/\/$/, "")}/api/v2`;
};

export async function inngestApi<T>(path: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (!process.env.INNGEST_DEV && process.env.INNGEST_SIGNING_KEY) {
    headers.authorization = `Bearer ${process.env.INNGEST_SIGNING_KEY}`;
  }
  const res = await fetch(`${base()}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Inngest API ${res.status} for ${path}`);
  return ((await res.json()) as { data: T }).data;
}

type Span = { name?: string; stepType?: string; stepOp?: string; status?: string; startedAt?: string; endedAt?: string; queuedAt?: string; children?: Span[] };

/** Names, states and times only. Inputs and outputs are never copied out. */
export async function nativeRun(runId: string, functionId: string): Promise<NativeRun> {
  const run = await inngestApi<{ status?: string; queuedAt?: string; startedAt?: string; endedAt?: string }>(`/runs/${encodeURIComponent(runId)}`);
  let spans: NativeRun["spans"] = [];
  try {
    const trace = await inngestApi<{ rootSpan?: Span }>(`/runs/${encodeURIComponent(runId)}/trace`);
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
  } catch {
    spans = [];
  }
  return {
    runId,
    functionId,
    status: run.status ?? "UNKNOWN",
    queuedAt: run.queuedAt ?? null,
    startedAt: run.startedAt ?? null,
    endedAt: run.endedAt ?? null,
    spans: spans.slice(0, 60),
    capturedAt: Date.now(),
  };
}
