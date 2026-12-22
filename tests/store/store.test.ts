import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COSTS, limits, SETTINGS } from "../../shared/limits";
import { verifyReceipt } from "../../shared/receipt";
import { harness } from "./harness";

let h: Awaited<ReturnType<typeof harness>>;
beforeAll(async () => {
  h = await harness();
});
afterAll(async () => {
  await h.mf.dispose();
});

const effects = async (lampId: string) =>
  (await h.db.prepare("SELECT COUNT(*) AS n FROM effects WHERE lamp_id = ?").bind(lampId).first<{ n: number }>())!.n;

describe("sessions and ownership", () => {
  it("creates isolated sessions with distinct session and lamp ids and a lamp that is ON", async () => {
    const [a, b] = [await h.open(), await h.open()];
    expect(a.sessionId).not.toBe(a.lampId);
    expect(a.lampId).not.toBe(b.lampId);
    const desk = await h.call("desk", { actor: a.actor });
    expect(desk.lamp).toMatchObject({ id: a.lampId, state: "ON", version: 1 });
  });

  it("refuses a wrong token, another session's case, and calls without the service token", async () => {
    const [a, b] = [await h.open(), await h.open()];
    const filed = await h.file(a.actor);
    await expect(h.call("desk", { actor: { sessionId: a.sessionId, token: b.token } })).rejects.toMatchObject({ code: "unauthorized" });
    await expect(h.call("caseView", { actor: b.actor, requestId: filed.requestId })).rejects.toMatchObject({ code: "not_found" });
    await expect(h.call("cancel", { actor: b.actor, requestId: filed.requestId, addressKey: h.address() })).rejects.toMatchObject({ code: "not_found" });
    await expect(h.call("receipt", { actor: b.actor, requestId: filed.requestId })).rejects.toMatchObject({ code: "not_found" });
    const bare = await fetch(`${h.url}/op/desk`, { method: "POST", body: JSON.stringify({ actor: a.actor }) });
    expect(bare.status).toBe(401);
  });

  it("enforces the per-address and per-day visitor allowance", async () => {
    const addressKey = h.address();
    for (let i = 0; i < 8; i++) await h.call("createSession", { addressKey });
    await expect(h.call("createSession", { addressKey })).rejects.toMatchObject({ code: "rate_limited" });
  });
});

describe("drafts and applications", () => {
  it("versions drafts and rejects stale or oversized edits", async () => {
    const { actor } = await h.open();
    await h.call("editDraft", { actor, revision: 1, reason: "first", addressKey: h.address() });
    await expect(h.call("editDraft", { actor, revision: 1, reason: "second", addressKey: h.address() })).rejects.toMatchObject({ code: "conflict" });
    await expect(h.call("editDraft", { actor, revision: 2, reason: "x".repeat(201), addressKey: h.address() })).rejects.toMatchObject({ code: "invalid" });
  });

  it("freezes the application: the database refuses to rewrite it", async () => {
    const { actor } = await h.open();
    const filed = await h.file(actor);
    await expect(h.db.prepare("UPDATE requests SET reason = 'other' WHERE id = ?").bind(filed.requestId).run()).rejects.toThrow(/immutable/);
    expect(filed.formHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("limits a desk to three cases", async () => {
    const { actor } = await h.open();
    for (let i = 0; i < 3; i++) await h.file(actor);
    await expect(h.file(actor)).rejects.toMatchObject({ code: "budget_exhausted" });
  });

  it("refuses an empty reason and an already-off lamp permanently", async () => {
    const { actor } = await h.open();
    for (const fixture of ["invalid-form", "already-off"] as const) {
      const filed = await h.file(actor, [fixture]);
      const result = await h.call("validate", { requestId: filed.requestId, runId: "run-v" });
      expect(result).toMatchObject({ ok: false, status: "REJECTED" });
      expect(await effects(filed.lampId)).toBe(0);
    }
  });
});

describe("approval", () => {
  it("accepts only the matching one-time nonce inside an open window", async () => {
    const { actor } = await h.open();
    const { requestId } = await h.file(actor);
    await expect(h.call("approve", { actor, requestId, nonce: "guess", addressKey: h.address() })).rejects.toMatchObject({ code: "conflict" });
    await h.call("validate", { requestId, runId: "r" });
    await h.call("setStatus", { requestId, status: "AUDITING" });
    await h.call("openApproval", { requestId, windowSeconds: 60 });
    await expect(h.call("approve", { actor, requestId, nonce: "guess", addressKey: h.address() })).rejects.toMatchObject({ code: "conflict" });
    const { approval } = await h.call("caseView", { actor, requestId });
    const first = await h.call("approve", { actor, requestId, nonce: approval.nonce!, addressKey: h.address() });
    const again = await h.call("approve", { actor, requestId, nonce: approval.nonce!, addressKey: h.address() });
    expect([first.repeated, again.repeated]).toEqual([false, true]);
  });

  it("expires an unanswered window and never expires an approved one", async () => {
    const { actor, lampId } = await h.open();
    const { requestId } = await h.file(actor);
    await h.call("validate", { requestId, runId: "r" });
    await h.call("setStatus", { requestId, status: "AUDITING" });
    await h.call("openApproval", { requestId, windowSeconds: -1 });
    const view = await h.call("caseView", { actor, requestId });
    await expect(h.call("approve", { actor, requestId, nonce: view.approval.nonce!, addressKey: h.address() })).rejects.toMatchObject({ code: "conflict" });
    expect((await h.call("setStatus", { requestId, status: "EXPIRED" })).status).toBe("EXPIRED");
    expect((await h.call("commit", { requestId, runId: "r" })).committed).toBe(false);
    expect(await effects(lampId)).toBe(0);
  });
});

describe("the lever", () => {
  it("will not move without approval, or with a department missing or unreconciled", async () => {
    const { actor, lampId } = await h.open();
    const unapproved = await h.file(actor);
    await h.call("setStatus", { requestId: unapproved.requestId, status: "EVALUATING" });
    expect((await h.call("commit", { requestId: unapproved.requestId, runId: "r" })).committed).toBe(false);

    const short = await h.file(actor);
    await h.ready(actor, short.requestId, ["seal", "energy", "paper"]);
    expect(await h.call("commit", { requestId: short.requestId, runId: "r" })).toMatchObject({ committed: false, status: "BLOCKED" });
    expect(await effects(lampId)).toBe(0);
  });

  it("switches off exactly once, however often it is asked", async () => {
    const { actor, lampId } = await h.open();
    const { requestId } = await h.file(actor);
    await h.ready(actor, requestId);
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => h.call("commit", { requestId, runId: `run-${i}` })));
    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(results[0]!.committed).toBe(true);
    expect(await effects(lampId)).toBe(1);
    const view = await h.call("caseView", { actor, requestId });
    expect(view).toMatchObject({ status: "COMPLETED", lamp: { state: "OFF", version: 2 } });
    await expect(h.db.prepare("UPDATE lamps SET state = 'ON' WHERE id = ?").bind(lampId).run()).rejects.toThrow(/relit/);
  });

  it("lets one of two competing applications win and supersedes the other", async () => {
    for (let trial = 0; trial < 5; trial++) {
      const { actor, lampId } = await h.open();
      const a = await h.file(actor);
      const b = await h.file(actor);
      await h.ready(actor, a.requestId);
      await h.ready(actor, b.requestId);
      const [x, y] = await Promise.all([h.call("commit", { requestId: a.requestId, runId: "a" }), h.call("commit", { requestId: b.requestId, runId: "b" })]);
      expect([x.committed, y.committed].sort()).toEqual([false, true]);
      expect([x, y].find((r) => !r.committed)).toMatchObject({ status: "SUPERSEDED" });
      expect(await effects(lampId)).toBe(1);
    }
  });

  it("resolves cancel against commit with exactly one winner and no contradiction", async () => {
    const tally = { cancel: 0, commit: 0 };
    for (let trial = 0; trial < 20; trial++) {
      const { actor, lampId } = await h.open();
      const { requestId } = await h.file(actor);
      await h.ready(actor, requestId);
      const cancel = () => h.call("cancel", { actor, requestId, addressKey: h.address() });
      const commit = () => h.call("commit", { requestId, runId: "r" });
      const [first, second] = trial % 2 ? [cancel(), commit()] : [commit(), cancel()];
      await Promise.all([first, second]);
      const view = await h.call("caseView", { actor, requestId });
      const count = await effects(lampId);
      if (view.status === "CANCELED") {
        tally.cancel++;
        expect([count, view.lamp.state]).toEqual([0, "ON"]);
      } else {
        tally.commit++;
        expect([view.status, count, view.lamp.state, view.cancelledAt]).toEqual(["COMPLETED", 1, "OFF", null]);
      }
    }
    console.log("cancel/commit race, 20 trials:", tally);
    expect(tally.cancel + tally.commit).toBe(20);
  });
});

describe("departments and batches", () => {
  it("records each attestation once and counts duplicate batch entries once", async () => {
    const { actor } = await h.open();
    const { requestId } = await h.file(actor);
    await h.ready(actor, requestId);
    const again = await h.call("attest", { requestId, dept: "seal", attestationId: "other", eventId: "e2", runId: "r2", outcome: "FAILED", evidence: "" });
    expect(again.inserted).toBe(false);
    const entries = [{ requestId, attestationId: `${requestId}:seal` }, { requestId, attestationId: `${requestId}:seal` }];
    const batch = await h.call("reconcileBatch", { batchId: "dup", entries });
    expect(batch).toMatchObject({ eventCount: 2, newRows: 0 });
  });
});

describe("receipts", () => {
  it("seals a signed receipt that verifies, and rejects altered or wrong-scope copies", async () => {
    const { actor } = await h.open();
    const { requestId, lampId } = await h.file(actor);
    await h.ready(actor, requestId);
    await h.call("commit", { requestId, runId: "run-lever" });
    await h.call("sealReceipt", { requestId });
    const signed = await h.call("receipt", { actor, requestId });
    const { publicKey } = await h.call("receiptKey", {});

    expect((await verifyReceipt(signed, publicKey, { requestId, lampId })).valid).toBe(true);
    expect((await verifyReceipt(signed, publicKey, { requestId: "req_other" })).valid).toBe(false);

    type Forged = { effect: { runId: string; afterVersion: number }; scope: { lampId: string }; form: { draftRevision: number; reason: string }; effectCount: number; status: string };
    const tamper = (change: (r: Forged) => unknown) => {
      const copy = structuredClone(signed);
      change(copy.receipt as unknown as Forged);
      return verifyReceipt(copy, publicKey);
    };
    for (const change of [
      (r: Forged) => (r.effect.runId = "run-forged"),
      (r: Forged) => (r.scope.lampId = "lamp_forged"),
      (r: Forged) => (r.form.draftRevision += 1),
      (r: Forged) => (r.effectCount = 2),
      (r: Forged) => (r.effect.afterVersion = 9),
      (r: Forged) => (r.form.reason = "something else"),
      (r: Forged) => (r.status = "CANCELED"),
    ]) {
      expect((await tamper(change)).valid).toBe(false);
    }
  });

  it("publishes exhibits only for the operator, with the session redacted", async () => {
    const { actor } = await h.open();
    const { requestId } = await h.file(actor);
    await expect(h.call("exhibit", { requestId })).rejects.toMatchObject({ code: "not_found" });
    await expect(h.call("publish", { operatorKey: "wrong", requestId, title: "x" })).rejects.toMatchObject({ code: "forbidden" });
    await h.call("publish", { operatorKey: "local-operator-key", requestId, title: "Open case" });
    const shown = await h.call("exhibit", { requestId });
    expect(shown.sessionId).toBe("redacted");
    expect(JSON.stringify(shown)).not.toContain(actor.sessionId);
    expect(shown.approval.nonce).toBeNull();
  });
});

describe("simultaneous submissions", () => {
  const settle = <T>(n: number, work: (i: number) => Promise<T>) =>
    Promise.allSettled(Array.from({ length: n }, (_, i) => work(i)));
  const won = (results: PromiseSettledResult<unknown>[]) => results.filter((r) => r.status === "fulfilled").length;

  const typed = async () => {
    const guest = await h.open();
    await h.call("editDraft", { actor: guest.actor, revision: 1, reason: "All at once.", addressKey: h.address() });
    return guest;
  };
  const casesOf = async (sessionId: string) =>
    (await h.db.prepare("SELECT COUNT(*) AS n FROM requests WHERE session_id = ?").bind(sessionId).first<{ n: number }>())!.n;

  it("never gives one desk more than three cases", async () => {
    const { actor, sessionId } = await typed();
    const results = await settle(12, () => h.call("createCase", { actor, revision: 1, priority: "routine", fixtures: [], addressKey: h.address() }));
    expect([won(results), await casesOf(sessionId)]).toEqual([3, 3]);
  });

  it("opens one case for one submission key, however many copies arrive", async () => {
    const { actor, sessionId } = await typed();
    const results = await settle(12, () => h.call("createCase", { actor, revision: 1, priority: "routine", fixtures: [], key: "same-click-0001", addressKey: h.address() }));
    const ids = new Set(results.map((r) => (r.status === "fulfilled" ? r.value.requestId : "refused")));
    expect([won(results), ids.size, await casesOf(sessionId)]).toEqual([12, 1, 1]);
    const next = await h.call("createCase", { actor, revision: 1, priority: "routine", fixtures: [], key: "second-click-002", addressKey: h.address() });
    expect(ids.has(next.requestId)).toBe(false);
  });

  it("never gives one desk more than six drills", async () => {
    const { actor } = await h.open();
    const results = await settle(15, () => h.call("createDrill", { actor, kind: "batch-flood", addressKey: h.address(), detail: {} }));
    expect(won(results)).toBe(6);
  });

  it("holds the hourly desk limit and the per-minute write limit under a burst", async () => {
    const addressKey = h.address();
    expect(won(await settle(20, () => h.call("createSession", { addressKey })))).toBe(8);
    const { actor } = await typed();
    const writer = h.address();
    const results = await settle(90, () => h.call("createDrill", { actor, kind: "batch-flood", addressKey: writer, detail: {} }));
    const refused = results.flatMap((r) => (r.status === "rejected" ? [(r.reason as { code: string }).code] : []));
    expect(refused.filter((code) => code === "rate_limited").length).toBeGreaterThanOrEqual(30);
  });

  it("accepts one countersignature and makes one effect from a burst", async () => {
    const { actor, lampId } = await h.open();
    const { requestId } = await h.file(actor);
    await h.ready(actor, requestId);
    const verdicts = await settle(10, () => h.call("commit", { requestId, runId: "run-lever" }));
    expect(won(verdicts)).toBe(10);
    expect(await effects(lampId)).toBe(1);
  });
});

describe("nothing reaches the lever early", () => {
  const lamp = async (lampId: string) => (await h.db.prepare("SELECT state FROM lamps WHERE id = ?").bind(lampId).first<{ state: string }>())!.state;
  const attested = async () => {
    const guest = await h.open();
    const { requestId } = await h.file(guest.actor);
    await h.attested(guest.actor, requestId);
    return { ...guest, requestId };
  };

  it("refuses to switch before the cooling-off has elapsed", async () => {
    const { requestId, lampId } = await attested();
    await h.call("cooldown", { requestId });
    await h.call("setStatus", { requestId, status: "EVALUATING" });
    await expect(h.writeNotice(requestId)).rejects.toMatchObject({ code: "conflict" });
    expect(await h.call("commit", { requestId, runId: "r" })).toMatchObject({ committed: false, status: "BLOCKED" });
    expect(await lamp(lampId)).toBe("ON");
  });

  it("refuses to switch without any cooling-off at all", async () => {
    const { requestId, lampId } = await attested();
    await h.call("setStatus", { requestId, status: "EVALUATING" });
    expect((await h.call("commit", { requestId, runId: "r" })).committed).toBe(false);
    expect(await lamp(lampId)).toBe("ON");
  });

  it("refuses to switch until the notice is written and graded", async () => {
    const { requestId, lampId } = await attested();
    await h.call("cooldown", { requestId });
    await h.elapse(requestId);
    await h.call("setStatus", { requestId, status: "EVALUATING" });
    expect(await h.call("commit", { requestId, runId: "r" })).toMatchObject({ committed: false, status: "BLOCKED" });
    expect(await lamp(lampId)).toBe("ON");
  });

  it("sets the length of the cooling-off itself and will not start it before the departments file", async () => {
    const guest = await h.open();
    const partial = await h.file(guest.actor);
    await h.attested(guest.actor, partial.requestId, ["seal"]);
    await expect(h.call("cooldown", { requestId: partial.requestId })).rejects.toMatchObject({ code: "conflict" });
    for (const [fixtures, seconds] of [[[], 20], [["long-cooling"], 90]] as const) {
      const filed = await h.file(guest.actor, [...fixtures]);
      await h.attested(guest.actor, filed.requestId);
      const { until } = await h.call("cooldown", { requestId: filed.requestId });
      expect(Math.abs((until - Date.now()) / 1000 - seconds)).toBeLessThan(5);
    }
  });

  it("grades the notice itself and ignores the caller's own marks", async () => {
    const { actor, requestId } = await attested();
    await h.call("cooldown", { requestId });
    await h.elapse(requestId);
    await h.call("setStatus", { requestId, status: "EVALUATING" });
    const verdict = await h.writeNotice(requestId, "The lamp has been switched off. The Minister approved this.");
    expect(verdict.accuracy).toBeLessThan(0.5);
    expect((await h.call("caseView", { actor, requestId })).notice?.verdict.accuracy).toBe(verdict.accuracy);
  });

  it("is enforced by the database even if the Worker's own guard were skipped", async () => {
    const { requestId, lampId } = await attested();
    await expect(
      h.db.prepare("UPDATE lamps SET state = 'OFF', version = 2, last_commit_request = ?, updated_at = ? WHERE id = ?").bind(requestId, Date.now(), lampId).run(),
    ).rejects.toThrow(/finished case/);
    expect(await lamp(lampId)).toBe("ON");
  });
});

describe("admission limits", () => {
  /** A ledger with small allowances, and visitors who are not the owner. */
  async function small(vars: Record<string, string>) {
    const ledger = await harness(vars);
    const visitor = async (addressKey = ledger.address()) => {
      const s = await ledger.call("createSession", { addressKey });
      const actor = { sessionId: s.sessionId, token: s.token };
      await ledger.call("editDraft", { actor, revision: 1, reason: "Lights out.", addressKey });
      const file = (key?: string) => ledger.call("createCase", { actor, revision: 1, priority: "routine", fixtures: [], addressKey, key });
      return { actor, addressKey, file, lampId: s.lampId };
    };
    return { ...ledger, visitor };
  }
  const refused = { code: "budget_exhausted" };

  it("clamps every setting, and ignores nonsense", () => {
    expect(limits({ PUBLIC_EXECUTIONS_PER_DAY: 1e12 }).PUBLIC_EXECUTIONS_PER_DAY).toBe(SETTINGS.PUBLIC_EXECUTIONS_PER_DAY.ceiling);
    for (const nonsense of ["unlimited", "-1", "", "1.5", undefined]) {
      expect(limits({ PUBLIC_EXECUTION_CUTOFF: nonsense }).PUBLIC_EXECUTION_CUTOFF).toBe(SETTINGS.PUBLIC_EXECUTION_CUTOFF.fallback);
    }
    expect(limits({ PUBLIC_SESSIONS_PER_DAY: "0" }).PUBLIC_SESSIONS_PER_DAY).toBe(0);
  });

  it("admits exactly the day's allowance when visitors arrive together", async () => {
    // Ten desks each save one draft, so ten previews are paid for first.
    const h2 = await small({ PUBLIC_EXECUTIONS_PER_DAY: String(10 * COSTS.preview + 3 * COSTS.case) });
    try {
      const visitors = [];
      for (let i = 0; i < 10; i++) visitors.push(await h2.visitor());
      const results = await Promise.allSettled(visitors.map((v) => v.file()));
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
      expect(results.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason.code)).toEqual(Array(7).fill("budget_exhausted"));
      expect(await h2.call("health", {})).toMatchObject({ admitting: false, closed: "day", publicCases: 3, allowance: { spentToday: 10 * COSTS.preview + 3 * COSTS.case } });
      // The owner's runs are not part of the public's day.
      const owner = await h2.open();
      await h2.file(owner.actor);
    } finally {
      await h2.mf.dispose();
    }
  });

  it("gives the allowance back the next day", async () => {
    const h2 = await small({ PUBLIC_EXECUTIONS_PER_DAY: String(COSTS.case + 2 * COSTS.preview) });
    try {
      await (await h2.visitor()).file();
      const late = await h2.visitor();
      await expect(late.file()).rejects.toMatchObject(refused);
      const today = new Date().toISOString().slice(0, 10);
      await h2.db.prepare("UPDATE counters SET key = replace(key, ?, '2000-01-01')").bind(today).run();
      await late.file();
    } finally {
      await h2.mf.dispose();
    }
  });

  it("keeps one address from taking the whole day", async () => {
    const h2 = await small({ EXECUTIONS_PER_ADDRESS_PER_DAY: String(COSTS.case + COSTS.preview) });
    try {
      const greedy = await h2.visitor("one-busy-address");
      await greedy.file();
      await expect(greedy.file()).rejects.toMatchObject(refused);
      await (await h2.visitor()).file();
    } finally {
      await h2.mf.dispose();
    }
  });

  it("stops at the month's cutoff, even between usage reports", async () => {
    const h2 = await small({ PUBLIC_EXECUTION_CUTOFF: String(1000 + 2 * (COSTS.case + COSTS.preview)) });
    try {
      await h2.call("health", { usage: { executions: 1000, limit: 50_000 } });
      await (await h2.visitor()).file();
      await (await h2.visitor()).file();
      const third = await h2.visitor();
      await expect(third.file()).rejects.toMatchObject(refused);
      // An unmoved figure does not forgive what was admitted after it.
      await h2.call("health", { usage: { executions: 1000, limit: 50_000 } });
      await expect(third.file()).rejects.toMatchObject(refused);
      await h2.call("health", { usage: { executions: 1000 + 2 * COSTS.case, limit: 50_000 } });
      await expect(third.file()).rejects.toMatchObject(refused);
      expect(await h2.call("health", {})).toMatchObject({ admitting: false, closed: "month" });
      // The provider's own limit binds whatever the settings say.
      await h2.call("health", { usage: { executions: 990, limit: 1000 } });
      const owner = await h2.open();
      await expect(h2.file(owner.actor)).rejects.toMatchObject(refused);
    } finally {
      await h2.mf.dispose();
    }
  });

  it("charges drills to the same day", async () => {
    const h2 = await small({ PUBLIC_EXECUTIONS_PER_DAY: String(COSTS["notice-bench"] + COSTS.preview) });
    try {
      const v = await h2.visitor();
      const drill = () => h2.call("createDrill", { actor: v.actor, kind: "notice-bench", detail: {}, addressKey: v.addressKey });
      await drill();
      await expect(drill()).rejects.toMatchObject(refused);
      await expect(v.file()).rejects.toMatchObject(refused);
    } finally {
      await h2.mf.dispose();
    }
  });

  it("pays for a preview before it runs, once per debounce window, and stops when the day is spent", async () => {
    const h2 = await harness({ PUBLIC_EXECUTIONS_PER_DAY: String(2 * COSTS.preview) });
    try {
      const addressKey = h2.address();
      const s = await h2.call("createSession", { addressKey });
      const actor = { sessionId: s.sessionId, token: s.token };
      let revision = 0;
      const type = (reason: string) => h2.call("editDraft", { actor, revision: ++revision, reason, addressKey });
      const quiet = () => h2.db.prepare("UPDATE drafts SET updated_at = updated_at - 2000").run();
      const today = async () => (await h2.call("health", {})).allowance.spentToday;

      expect((await type("   ")).announce).toBe(false);
      expect(await today()).toBe(0);
      await quiet();
      expect((await type("I")).announce).toBe(true);
      expect((await type("I wo")).announce).toBe(true);
      expect(await today()).toBe(COSTS.preview);
      await quiet();
      expect((await type("I would")).announce).toBe(true);
      expect(await today()).toBe(2 * COSTS.preview);
      await quiet();
      const refusedPreview = await type("I would like to sleep.");
      expect(refusedPreview).toMatchObject({ announce: false, revision, reason: "I would like to sleep." });
      expect(await today()).toBe(2 * COSTS.preview);
      // A repeated save neither announces nor pays again, and the run itself costs nothing more.
      expect((await h2.call("editDraft", { actor, revision, reason: "I would like to sleep.", addressKey })).announce).toBe(false);
      await h2.call("writePreview", { draftId: refusedPreview.id, revision: 2, text: "Heard.", runId: "run-p" });
      expect(await today()).toBe(2 * COSTS.preview);
    } finally {
      await h2.mf.dispose();
    }
  });

  it("announces only as many previews as fit when desks type at once", async () => {
    const h2 = await harness({ PUBLIC_EXECUTIONS_PER_DAY: String(3 * COSTS.preview) });
    try {
      const desks = [];
      for (let i = 0; i < 10; i++) {
        const addressKey = h2.address();
        const s = await h2.call("createSession", { addressKey });
        desks.push({ actor: { sessionId: s.sessionId, token: s.token }, addressKey });
      }
      const saved = await Promise.all(desks.map((d) => h2.call("editDraft", { actor: d.actor, revision: 1, reason: "Now.", addressKey: d.addressKey })));
      expect(saved.filter((r) => r.announce)).toHaveLength(3);
    } finally {
      await h2.mf.dispose();
    }
  });

  it("keeps exhibits and receipts readable when nothing more can start", async () => {
    const h2 = await small({ PUBLIC_EXECUTION_CUTOFF: "0", OPERATOR_EXECUTION_CUTOFF: "48000" });
    try {
      const owner = await h2.open();
      const filed = await h2.file(owner.actor);
      await h2.call("cancel", { actor: owner.actor, requestId: filed.requestId, addressKey: h2.address() });
      await h2.call("sealReceipt", { requestId: filed.requestId });
      await h2.call("publish", { operatorKey: "local-operator-key", requestId: filed.requestId, title: "Withdrawn" });
      await expect((await h2.visitor()).file()).rejects.toMatchObject(refused);
      expect(await h2.call("exhibits", {})).toHaveLength(1);
      expect((await h2.call("exhibit", { requestId: filed.requestId })).status).toBe("CANCELED");
      expect((await h2.call("receipt", { requestId: filed.requestId })).digest).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await h2.mf.dispose();
    }
  });
});

describe("the reserve for late visitors", () => {
  const late = () =>
    harness({ PUBLIC_EXECUTIONS_PER_DAY: String(COSTS.preview), JUDGE_RESERVE_PER_DAY: String(COSTS.case * 2 + 20), PUBLIC_SESSIONS_PER_DAY: "1", RESERVED_SESSIONS_PER_DAY: "3" });

  it("lets a newcomer open a desk and file once after the day is spent, and no more", async () => {
    const h2 = await late();
    const visit = async () => {
      const addressKey = h2.address();
      const s = await h2.call("createSession", { addressKey });
      const actor = { sessionId: s.sessionId, token: s.token };
      const fileOnce = async (revision: number) => {
        await h2.call("editDraft", { actor, revision, reason: `Darkness, please (${revision}).`, addressKey });
        return h2.call("createCase", { actor, revision, priority: "routine", fixtures: [], addressKey });
      };
      return { addressKey, fileOnce };
    };
    const first = await visit(); // takes the one general desk and, in drafting, the general executions
    await first.fileOnce(1);
    const judge = await visit(); // the desk and the case both come from the reserve
    expect((await judge.fileOnce(1)).requestId).toMatch(/^req_/);
    await expect(judge.fileOnce(2)).rejects.toThrow(/public allowance is spent/);
    await expect(h2.call("createSession", { addressKey: judge.addressKey })).rejects.toThrow(/all of today's visitors/);
    expect(await h2.call("health", {})).toMatchObject({ closed: "day", onReserve: false });
    await h2.mf.dispose();
  });
});
