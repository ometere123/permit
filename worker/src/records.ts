/** Reading the record, filing native evidence and issuing signed receipts. */
import { canonical, sha256 } from "../../shared/canonical";
import type { AttestationView, BatchView, CaseView, Exhibit, NativeRun, NoticeView, SignedReceipt, StoreArgs, StoreResult } from "../../shared/contract";
import { caseNumber, type Department, type Fixture, isTerminal } from "../../shared/domain";
import { COSTS, limits, nextUtcDay, utcDay } from "../../shared/limits";
import { type JournalEntry, provePrimitives } from "../../shared/primitives";
import { RECEIPT_LIMITS, RECEIPT_VERSION } from "../../shared/receipt";
import { safeEqual } from "./auth";
import { all, type Env, now, one, receiptKey, run, signDigest, spent, StoreError } from "./db";
import { dayKey, monthRoom, readUsage, UNREPORTED } from "./budget";
import { session } from "./visitor";
import { effectOf, request, type RequestRow } from "./workflow";

/** How long to wait for native evidence before sealing a receipt without it. */
const SEAL_GRACE_MS = 45_000;

async function journalOf(env: Env, requestId: string): Promise<JournalEntry[]> {
  const rows = await all<{ seq: number; run_id: string; function_id: string; step_id: string; attempt: number; status: "ok" | "failed"; event_id: string | null; detail: string | null; observed_at: number }>(
    env.DB,
    "SELECT * FROM journal WHERE request_id = ? ORDER BY seq LIMIT 200",
    requestId,
  );
  return rows.map((e) => ({
    seq: e.seq,
    runId: e.run_id,
    functionId: e.function_id,
    stepId: e.step_id,
    attempt: e.attempt,
    status: e.status,
    eventId: e.event_id,
    detail: e.detail ? safeJson(e.detail) : null,
    observedAt: e.observed_at,
  }));
}

const safeJson = (text: string): Record<string, unknown> => {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { note: text };
  }
};

async function buildView(env: Env, r: RequestRow): Promise<CaseView> {
  const [lamp, attestations, batches, journal, nativeRows, effect, sealed] = await Promise.all([
    one<{ id: string; state: "ON" | "OFF"; version: number }>(env.DB, "SELECT id, state, version FROM lamps WHERE id = ?", r.lamp_id),
    all<{ dept: Department; outcome: "PASSED" | "FAILED"; evidence: string; run_id: string; created_at: number; batch_id: string | null }>(
      env.DB,
      "SELECT * FROM attestations WHERE request_id = ? ORDER BY created_at, dept",
      r.id,
    ),
    all<{ id: string; event_count: number; new_rows: number; created_at: number }>(
      env.DB,
      "SELECT * FROM batches WHERE id IN (SELECT batch_id FROM ledger WHERE request_id = ?) ORDER BY created_at",
      r.id,
    ),
    journalOf(env, r.id),
    all<{ body: string }>(env.DB, "SELECT body FROM native_runs WHERE request_id = ? ORDER BY captured_at, run_id", r.id),
    effectOf(env, r.id),
    one<{ request_id: string }>(env.DB, "SELECT request_id FROM receipts WHERE request_id = ?", r.id),
  ]);
  const batchViews: BatchView[] = batches.map((b) => ({ id: b.id, eventCount: b.event_count, newRows: b.new_rows, createdAt: b.created_at }));
  return {
    id: r.id,
    caseNumber: caseNumber(r.id),
    sessionId: r.session_id,
    status: r.status,
    statusReason: r.status_reason,
    reason: r.reason,
    priority: r.priority,
    fixtures: JSON.parse(r.fixtures) as Fixture[],
    previewStatus: r.preview_status,
    formHash: r.form_hash,
    draftId: r.draft_id,
    draftRevision: r.draft_revision,
    expectedVersion: r.expected_version,
    lamp: lamp!,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    completedAt: r.completed_at,
    approval: {
      deadline: r.approval_deadline,
      approvedAt: r.approved_at,
      nonce: r.status === "WAITING_APPROVAL" && !r.approved_at ? r.approval_nonce : null,
    },
    cooloffUntil: r.cooloff_until,
    cancelledAt: r.cancelled_at,
    departments: attestations.map((a): AttestationView => ({ dept: a.dept, outcome: a.outcome, evidence: a.evidence, runId: a.run_id, createdAt: a.created_at, batchId: a.batch_id })),
    batches: batchViews,
    notice: r.notice ? (JSON.parse(r.notice) as NoticeView) : null,
    effect,
    journal,
    nativeRuns: nativeRows.map((n) => JSON.parse(n.body) as NativeRun),
    primitives: provePrimitives({ journal, priority: r.priority, previewRunId: r.preview_run_id, batchRunIds: batchViews.map((b) => b.id) }),
    receiptSealed: sealed !== null,
    feedback: r.feedback === null ? null : r.feedback === 1,
  };
}

export async function caseView(env: Env, args: StoreArgs<"caseView">): Promise<CaseView> {
  const s = await session(env, args.actor);
  const r = await request(env, args.requestId);
  if (r.session_id !== s.id) throw new StoreError("not_found", "Unknown case.");
  return buildView(env, r);
}

/** A published case, with everything that could identify or steer a session removed. */
export async function exhibit(env: Env, args: StoreArgs<"exhibit">): Promise<CaseView> {
  const r = await request(env, args.requestId);
  if (!r.exhibit_title) throw new StoreError("not_found", "That case is not a public exhibit.");
  const view = await buildView(env, r);
  return { ...view, sessionId: "redacted", approval: { ...view.approval, nonce: null } };
}

export async function exhibits(env: Env): Promise<Exhibit[]> {
  const rows = await all<RequestRow>(env.DB, "SELECT * FROM requests WHERE exhibit_title IS NOT NULL ORDER BY created_at LIMIT 40");
  return Promise.all(
    rows.map(async (r) => {
      const view = await buildView(env, r);
      return { id: r.id, title: r.exhibit_title!, status: r.status, createdAt: r.created_at, observed: view.primitives.filter((p) => p.observed).length };
    }),
  );
}

export async function publish(env: Env, args: StoreArgs<"publish">): Promise<null> {
  if (!env.OPERATOR_KEY || !(await safeEqual(env.OPERATOR_KEY, args.operatorKey ?? ""))) {
    throw new StoreError("forbidden", "Only the Department's operator can publish exhibits.");
  }
  const title = String(args.title).slice(0, 80);
  const changed = await run(env.DB, "UPDATE requests SET exhibit_title = ? WHERE id = ?", title, args.requestId);
  if (changed !== 1) throw new StoreError("not_found", "Unknown case.");
  // One case per title: a newer capture takes the older one off display.
  await run(env.DB, "UPDATE requests SET exhibit_title = NULL WHERE exhibit_title = ? AND id != ?", title, args.requestId);
  return null;
}

export async function runIndex(env: Env, a: StoreArgs<"runIndex">): Promise<StoreResult<"runIndex">> {
  const rows = await all<{ run_id: string; function_id: string; spans: number }>(
    env.DB,
    `SELECT j.run_id, j.function_id, MIN(j.seq) AS first,
       COALESCE((SELECT json_array_length(n.body, '$.spans') FROM native_runs n WHERE n.run_id = j.run_id), 0) AS spans
     FROM journal j WHERE j.request_id = ? GROUP BY j.run_id, j.function_id ORDER BY first LIMIT 20`,
    a.requestId,
  );
  return rows.map((r) => ({ runId: r.run_id, functionId: r.function_id, spans: r.spans }));
}

export async function fileNativeRuns(env: Env, a: StoreArgs<"fileNativeRuns">): Promise<null> {
  const at = now();
  for (const item of a.runs.slice(0, 20)) {
    // A later reading never replaces a fuller one with an emptier one.
    await run(
      env.DB,
      `INSERT INTO native_runs (run_id, request_id, body, captured_at) VALUES (?1,?2,?3,?4)
       ON CONFLICT (run_id) DO UPDATE SET body = excluded.body, captured_at = excluded.captured_at
       WHERE json_array_length(excluded.body, '$.spans') >= json_array_length(native_runs.body, '$.spans')`,
      item.runId,
      a.requestId,
      JSON.stringify({ ...item, spans: item.spans.slice(0, 60) }),
      at,
    );
  }
  return null;
}

async function receiptBody(env: Env, r: RequestRow): Promise<Record<string, unknown>> {
  const view = await buildView(env, r);
  const native = new Map(view.nativeRuns.map((n) => [n.runId, n]));
  const runs = (await runIndex(env, { requestId: r.id })).map((entry) => ({
    runId: entry.runId,
    functionId: entry.functionId,
    nativeStatus: native.get(entry.runId)?.status ?? "not captured",
  }));
  return {
    version: RECEIPT_VERSION,
    requestId: r.id,
    caseNumber: view.caseNumber,
    status: view.status,
    statusReason: view.statusReason,
    mode: view.fixtures.length ? "drill" : "standard",
    scope: { sessionRef: (await sha256(r.session_id)).slice(0, 16), lampId: r.lamp_id },
    form: {
      requestId: r.id,
      lampId: r.lamp_id,
      expectedVersion: r.expected_version,
      draftId: r.draft_id,
      draftRevision: r.draft_revision,
      reason: r.reason,
      priority: r.priority,
      action: "switch-off",
      hash: r.form_hash,
    },
    fixtures: view.fixtures,
    previewStatus: view.previewStatus,
    timestamps: { filedAt: view.createdAt, finishedAt: view.completedAt },
    approval: { approvedAt: view.approval.approvedAt },
    cancellation: { cancelledAt: view.cancelledAt },
    departments: view.departments,
    batches: view.batches,
    notice: view.notice,
    effect: view.effect,
    effectCount: view.effect ? 1 : 0,
    primitives: view.primitives,
    runs,
    traceManifest: view.journal.map((e) => ({ seq: e.seq, runId: e.runId, functionId: e.functionId, stepId: e.stepId, attempt: e.attempt, status: e.status, observedAt: e.observedAt })),
    limits: RECEIPT_LIMITS,
  };
}

export async function sealReceipt(env: Env, a: StoreArgs<"sealReceipt">): Promise<StoreResult<"sealReceipt">> {
  const r = await request(env, a.requestId);
  if (!isTerminal(r.status)) return { sealed: false, digest: null };
  const existing = await one<{ digest: string }>(env.DB, "SELECT digest FROM receipts WHERE request_id = ?", r.id);
  if (existing) return { sealed: true, digest: existing.digest };
  // Round-trip so the signed bytes are exactly what a download contains.
  const body = canonical(JSON.parse(JSON.stringify(await receiptBody(env, r))));
  const digest = await sha256(body);
  const { signature, keyId } = await signDigest(env, digest);
  await run(env.DB, "INSERT OR IGNORE INTO receipts (request_id, body, digest, signature, key_id, created_at) VALUES (?,?,?,?,?,?)", r.id, body, digest, signature, keyId, now());
  const stored = (await one<{ digest: string }>(env.DB, "SELECT digest FROM receipts WHERE request_id = ?", r.id))!;
  return { sealed: true, digest: stored.digest };
}

export async function receipt(env: Env, a: StoreArgs<"receipt">): Promise<SignedReceipt> {
  const r = await request(env, a.requestId);
  if (!r.exhibit_title) {
    if (!a.actor) throw new StoreError("unauthorized", "Open the desk that filed this case to read its receipt.");
    const s = await session(env, a.actor);
    if (r.session_id !== s.id) throw new StoreError("not_found", "Unknown case.");
  }
  if (!isTerminal(r.status)) throw new StoreError("conflict", "The case is still open. A receipt is issued when it finishes.");
  let row = await one<{ body: string; digest: string; signature: string; key_id: string }>(env.DB, "SELECT * FROM receipts WHERE request_id = ?", r.id);
  if (!row) {
    if (now() - (r.completed_at ?? r.updated_at) < SEAL_GRACE_MS) {
      throw new StoreError("conflict", "The Records Office is still filing the native trace. Try again in a few seconds.");
    }
    await sealReceipt(env, { requestId: r.id });
    row = (await one(env.DB, "SELECT * FROM receipts WHERE request_id = ?", r.id))!;
  }
  return { receipt: JSON.parse(row!.body) as Record<string, unknown>, digest: row!.digest, signature: row!.signature, algorithm: "Ed25519", keyId: row!.key_id };
}

export async function publicKey(env: Env): Promise<StoreResult<"receiptKey">> {
  const { keyId, publicKey } = await receiptKey(env);
  return { keyId, publicKey };
}

export async function health(env: Env, a: StoreArgs<"health">): Promise<StoreResult<"health">> {
  if (a.usage) {
    const before = await readUsage(env);
    await run(env.DB, "INSERT OR REPLACE INTO meta (key, value) VALUES ('usage', ?)", JSON.stringify({ executions: a.usage.executions, limit: a.usage.limit, at: now() }));
    // Only a figure that has moved can be taken to include what we admitted.
    if (before?.executions !== a.usage.executions) await run(env.DB, "DELETE FROM counters WHERE key = ?", UNREPORTED);
  }
  const at = now();
  const set = limits(env);
  const lastUsage = await readUsage(env);
  const publicSessionsToday = await spent(env.DB, `sessions:public:${utcDay(at)}`);
  const publicCases = await spent(env.DB, `cases:public:${utcDay(at)}`);
  const publicDrills = await spent(env.DB, `drills:public:${utcDay(at)}`);
  const spentToday = await spent(env.DB, dayKey(at));
  const monthSpent = monthRoom(env, lastUsage, false) - (await spent(env.DB, UNREPORTED)) < COSTS.case;
  const generalSpent = spentToday + COSTS.case > set.PUBLIC_EXECUTIONS_PER_DAY || publicSessionsToday >= set.PUBLIC_SESSIONS_PER_DAY;
  const daySpent =
    spentToday + COSTS.case > set.PUBLIC_EXECUTIONS_PER_DAY + set.JUDGE_RESERVE_PER_DAY ||
    publicSessionsToday >= set.PUBLIC_SESSIONS_PER_DAY + set.RESERVED_SESSIONS_PER_DAY;
  return {
    publicSessionsToday,
    publicCases,
    publicDrills,
    lastUsage,
    admitting: !monthSpent && !daySpent,
    closed: monthSpent ? "month" : daySpent ? "day" : null,
    onReserve: !monthSpent && !daySpent && generalSpent,
    allowance: {
      spentToday,
      perDay: set.PUBLIC_EXECUTIONS_PER_DAY,
      monthlyCutoff: set.PUBLIC_EXECUTION_CUTOFF,
      reopensAt: nextUtcDay(at),
    },
  };
}
