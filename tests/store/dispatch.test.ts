/**
 * Fault injection at the one seam between the ledger and Inngest: the real route
 * handlers and the real ledger, with `inngest.send` made to fail on demand.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreArgs, StoreOp } from "../../shared/contract";
import { harness } from "./harness";

const fake = vi.hoisted(() => ({
  send: vi.fn(),
  score: vi.fn(),
  store: null as null | ((op: string, args: unknown) => Promise<unknown>),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/src/inngest/client", () => ({ inngest: { send: fake.send, score: { experiment: fake.score } } }));
vi.mock("@/src/server/store", () => ({ store: (op: string, args: unknown) => fake.store!(op, args) }));

const { POST: file } = await import("../../app/api/requests/route");
const { GET: read } = await import("../../app/api/requests/[requestId]/route");
const { POST: approve } = await import("../../app/api/requests/[requestId]/approve/route");
const { POST: cancel } = await import("../../app/api/requests/[requestId]/cancel/route");
const { POST: feedback } = await import("../../app/api/requests/[requestId]/feedback/route");

let h: Awaited<ReturnType<typeof harness>>;
beforeAll(async () => {
  h = await harness();
  fake.store = (op, args) => h.call(op as StoreOp, args as StoreArgs<StoreOp>);
});
afterAll(async () => {
  await h.mf.dispose();
});
beforeEach(() => {
  fake.send.mockReset().mockResolvedValue({ ids: ["e"] });
  fake.score.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

type Guest = Awaited<ReturnType<typeof h.open>>;
const headers = (g: Guest) => ({ authorization: `Bearer ${g.token}`, "content-type": "application/json", "x-forwarded-for": h.address() });
const post = (g: Guest, path: string, body: unknown) => new Request(`http://site${path}`, { method: "POST", headers: headers(g), body: JSON.stringify(body) });
const at = (requestId: string) => ({ params: Promise.resolve({ requestId }) });
const sent = () => fake.send.mock.calls.map(([event]) => event as { name: string; id: string; data: { requestId: string } });

async function guest() {
  const g = await h.open();
  await h.call("editDraft", { actor: g.actor, revision: 1, reason: "Bedtime.", addressKey: h.address() });
  return g;
}
const filing = (g: Guest, key = crypto.randomUUID()) =>
  file(post(g, "/api/requests", { sessionId: g.sessionId, revision: 1, key }), {});
const view = async (g: Guest, requestId: string) => {
  const res = await read(new Request(`http://site/api/requests/${requestId}?desk=${g.sessionId}`, { headers: headers(g) }), at(requestId));
  return (await res.json()) as { status: string };
};
const later = (seconds: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + seconds * 1000);
};

describe("filing", () => {
  it("survives one lost send", async () => {
    const g = await guest();
    fake.send.mockRejectedValueOnce(new Error("socket hang up"));
    const res = await filing(g);
    expect(res.status).toBe(201);
    expect(sent()).toHaveLength(2);
    expect(new Set(sent().map((e) => e.id)).size).toBe(1);
  });

  it("never fails a case just because Inngest would not confirm it", async () => {
    const g = await guest();
    fake.send.mockRejectedValue(new Error("502 after the event was accepted"));
    const res = await filing(g);
    const body = (await res.json()) as { requestId: string; delivery: string };
    expect(res.status).toBe(202);
    expect(body.delivery).toBe("pending");
    expect((await view(g, body.requestId)).status).toBe("SUBMITTED");
  });

  it("sends again when the same submission is pressed twice", async () => {
    const g = await guest();
    const key = crypto.randomUUID();
    fake.send.mockRejectedValue(new Error("down"));
    const first = (await (await filing(g, key)).json()) as { requestId: string };
    fake.send.mockReset().mockResolvedValue({ ids: ["e"] });
    const again = await filing(g, key);
    expect(again.status).toBe(200);
    expect(sent().map((e) => [e.name, e.data.requestId])).toEqual([["permit/case.requested", first.requestId]]);
  });

  it("redelivers a stranded case when its owner comes back to it", async () => {
    const g = await guest();
    fake.send.mockRejectedValue(new Error("down"));
    const { requestId } = (await (await filing(g)).json()) as { requestId: string };
    fake.send.mockReset().mockResolvedValue({ ids: ["e"] });
    await view(g, requestId);
    expect(sent()).toHaveLength(0); // too soon to call it stranded
    later(20);
    await view(g, requestId);
    await view(g, requestId);
    expect(sent().map((e) => e.name)).toEqual(["permit/case.requested"]); // once, not on every poll
  });

  it("gives up honestly once the case has passed its deadline undelivered", async () => {
    const g = await guest();
    fake.send.mockRejectedValue(new Error("down"));
    const { requestId } = (await (await filing(g)).json()) as { requestId: string };
    later(21 * 60);
    await view(g, requestId);
    vi.useRealTimers();
    expect((await view(g, requestId)).status).toBe("FAILED");
  });
});

/** A case paused at the countersignature window. */
async function waiting() {
  const g = await guest();
  const { requestId } = (await (await filing(g)).json()) as { requestId: string };
  await h.call("validate", { requestId, runId: "run" });
  await h.call("setStatus", { requestId, status: "AUDITING" });
  await h.call("openApproval", { requestId, windowSeconds: 300 });
  const { approval } = await h.call("caseView", { actor: g.actor, requestId });
  fake.send.mockClear();
  return { g, requestId, nonce: approval.nonce! };
}

describe("after filing", () => {
  it("says a countersignature is on file even when announcing it fails", async () => {
    const { g, requestId, nonce } = await waiting();
    fake.send.mockRejectedValue(new Error("down"));
    const res = await approve(post(g, "/approve", { sessionId: g.sessionId, nonce }), at(requestId));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ approved: true, delivered: false });
  });

  it("announces a repeated countersignature under a new event id", async () => {
    const { g, requestId, nonce } = await waiting();
    await approve(post(g, "/approve", { sessionId: g.sessionId, nonce }), at(requestId));
    await approve(post(g, "/approve", { sessionId: g.sessionId, nonce }), at(requestId));
    const ids = sent().map((e) => e.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("says a withdrawal stands even when announcing it fails", async () => {
    const { g, requestId } = await waiting();
    fake.send.mockRejectedValue(new Error("down"));
    const res = await cancel(post(g, "/cancel", { sessionId: g.sessionId }), at(requestId));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ cancelled: true, delivered: false });
  });

  it("does not claim a reader's verdict was scored when Inngest refused it", async () => {
    const g = await guest();
    const { requestId } = await h.call("createCase", { actor: g.actor, revision: 1, priority: "routine", fixtures: [], addressKey: h.address() });
    await h.ready(g.actor, requestId);
    await h.db.prepare("UPDATE requests SET notice = json_set(notice, '$.experimentRef', json(?)) WHERE id = ?")
      .bind(JSON.stringify({ experimentName: "notice-style", variant: "gazette" }), requestId).run();
    fake.score.mockRejectedValue(new Error("down"));
    const res = await feedback(post(g, "/feedback", { sessionId: g.sessionId, liked: true }), at(requestId));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ recorded: true, scored: false });
    expect(fake.score.mock.calls.length).toBeGreaterThan(1);
  });
});
