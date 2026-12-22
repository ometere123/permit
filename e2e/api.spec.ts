import { type APIRequestContext, expect, request, test } from "@playwright/test";

/** Negative paths at the public edge. None of these may change anything. */
// The shared settings add the operator header; these checks must start without it.
const plain = (baseURL: string) => request.newContext({ baseURL, extraHTTPHeaders: {} });

async function guest(base: string) {
  const api = await plain(base);
  const operator = process.env.PERMIT_OPERATOR_KEY ?? (process.env.PERMIT_BASE_URL ? undefined : "local-operator-key");
  const res = await api.post("/api/session", { data: {}, headers: operator ? { "x-permit-operator": operator } : {} });
  expect(res.status()).toBe(201);
  const session = (await res.json()) as { sessionId: string; lampId: string; token: string };
  return { api, ...session };
}

const state = async (api: APIRequestContext, sessionId: string) =>
  (await (await api.get(`/api/session/${sessionId}`)).json()) as { lamp: { state: string; version: number } };

test("refuses malformed, cross-site, oversized and undeclared requests", async ({ baseURL }) => {
  const a = await guest(baseURL!);
  const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
    a.api.post(path, { data: data as string, headers: { "content-type": "application/json", ...headers } });
  const file = { sessionId: a.sessionId, revision: 0, fixtures: [] as string[] };

  expect((await post("/api/requests", file, { origin: "https://elsewhere.example" })).status()).toBe(403);
  expect((await post("/api/requests", "reason=dark", { "content-type": "text/plain" })).status()).toBe(415);
  expect((await post("/api/requests", { ...file, padding: "x".repeat(4000) })).status()).toBe(413);
  expect((await post("/api/requests", "{not json")).status()).toBe(400);
  expect((await post("/api/requests", { ...file, fixtures: ["drop-tables"] })).status()).toBe(400);
  expect((await post("/api/stress", { sessionId: a.sessionId, kind: "send-10000-events" })).status()).toBe(400);
  expect((await post("/api/requests", { ...file, sessionId: "../../etc" })).status()).toBe(400);
  expect((await post("/api/exhibits", { requestId: "req_0000000000000000" })).status()).toBe(403);
  expect((await post("/api/exhibits", { requestId: "req_0000000000000000" }, { "x-permit-operator": "guess" })).status()).toBe(403);

  expect((await state(a.api, a.sessionId)).lamp).toMatchObject({ state: "ON", version: 1 });
});

test("one visitor can neither read nor steer another's desk", async ({ baseURL }) => {
  const a = await guest(baseURL!);
  const b = await guest(baseURL!);
  expect(a.sessionId).not.toBe(b.sessionId);
  expect(a.lampId).not.toBe(b.lampId);

  expect((await b.api.get(`/api/session/${a.sessionId}`)).status()).toBe(401);
  const forged = await b.api.post("/api/requests", {
    data: { sessionId: a.sessionId, revision: 0 },
    headers: { authorization: `Bearer ${b.token}` },
  });
  expect([401, 403]).toContain(forged.status());
});

test("the guest token stays out of reach of page scripts", async ({ baseURL }) => {
  const api = await plain(baseURL!);
  const res = await api.post("/api/session", {
    data: {},
    headers: process.env.PERMIT_BASE_URL ? {} : { "x-permit-operator": "local-operator-key" },
  });
  expect(res.headers()["set-cookie"]).toMatch(/permit_s_ses_[a-f0-9]+=.*HttpOnly/i);
});
