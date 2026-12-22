import type { StoreArgs, StoreErrorCode, StoreOp, StoreResult } from "./contract";

export class StoreRequestError extends Error {
  constructor(
    readonly code: StoreErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type StoreTransport = { url: string; token: () => Promise<string> | string; fetcher?: typeof fetch };

export async function callStore<K extends StoreOp>(transport: StoreTransport, op: K, args: StoreArgs<K>): Promise<StoreResult<K>> {
  const res = await (transport.fetcher ?? fetch)(`${transport.url}/op/${op}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await transport.token()}` },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { result?: StoreResult<K>; error?: { code: StoreErrorCode; message: string } } | null;
  if (!res.ok || !body || !("result" in body)) {
    throw new StoreRequestError(body?.error?.code ?? "conflict", body?.error?.message ?? `Ledger unavailable (${res.status}).`, res.status);
  }
  return body.result as StoreResult<K>;
}
