/** Operations the workflow performs. Each is safe to repeat. */
import { formHash, randomHex } from "../../shared/canonical";
import type { BatchView, EffectView, NoticeView, StoreArgs, StoreResult, Verdict } from "../../shared/contract";
import { type CaseStatus, caseNumber, DEPARTMENTS, type Department, type Fixture, isTerminal, type Priority, REASON_MAX, TIMINGS } from "../../shared/domain";
import { COSTS } from "../../shared/limits";
import { type NoticeVerdict, scoreNotice } from "../../shared/notice";
import { all, type Env, NOT_TERMINAL, now, one, run, StoreError, take } from "./db";
import { spend } from "./budget";
import { nonceHash } from "./visitor";

export type RequestRow = {
  id: string;
  session_id: string;
  lamp_id: string;
  draft_id: string;
  draft_revision: number;
  reason: string;
  form_hash: string;
  expected_version: number;
  priority: Priority;
  fixtures: string;
  preview_status: "previewed" | "skipped";
  preview_run_id: string | null;
  status: CaseStatus;
  status_reason: string | null;
  approval_nonce: string | null;
  approval_deadline: number | null;
  approved_at: number | null;
  cancelled_at: number | null;
  cooloff_until: number | null;
  notice: string | null;
  feedback: number | null;
  deadline: number;
  exhibit_title: string | null;
  created_at: number;
  updated_at: number;
  completed_at: number | null;
};

export async function request(env: Env, id: string): Promise<RequestRow> {
  const row = await one<RequestRow>(env.DB, "SELECT * FROM requests WHERE id = ?", id);
  if (!row) throw new StoreError("not_found", "Unknown case.");
  return row;
}

const recompute = (r: RequestRow) =>
  formHash({
    requestId: r.id,
    lampId: r.lamp_id,
    expectedVersion: r.expected_version,
    draftId: r.draft_id,
    draftRevision: r.draft_revision,
    reason: r.reason,
    priority: r.priority,
    action: "switch-off",
  });

const lampOf = async (env: Env, id: string) =>
  (await one<{ state: "ON" | "OFF"; version: number }>(env.DB, "SELECT state, version FROM lamps WHERE id = ?", id))!;

/** Moves a case forward. A finished case is never reopened. */
export async function setStatus(env: Env, args: StoreArgs<"setStatus">): Promise<StoreResult<"setStatus">> {
  const terminal = isTerminal(args.status);
  const guard = args.status === "EXPIRED" ? "AND approved_at IS NULL" : "";
  await run(
    env.DB,
    `UPDATE requests SET status = ?1, status_reason = COALESCE(?2, status_reason), updated_at = ?3,
       completed_at = CASE WHEN ?4 = 1 THEN ?3 ELSE completed_at END
     WHERE id = ?5 AND ${NOT_TERMINAL} ${guard}`,
    args.status,
    args.reason ?? null,
    now(),
    terminal ? 1 : 0,
    args.requestId,
  );
  return { status: (await request(env, args.requestId)).status };
}

export async function validate(env: Env, args: StoreArgs<"validate">): Promise<StoreResult<"validate">> {
  const r = await request(env, args.requestId);
  if (isTerminal(r.status)) {
    return { ok: false, reason: r.status_reason ?? `The case is already ${r.status}.`, status: r.status };
  }
  await setStatus(env, { requestId: r.id, status: "VALIDATING" });
  const lamp = await lampOf(env, r.lamp_id);
  const problem = !r.reason.trim()
    ? "The reason box is empty. Form DI-1 cannot be processed."
    : r.reason.length > REASON_MAX
      ? "The reason overflows the form."
      : lamp.state === "OFF"
        ? "That lamp is already off. There is nothing to switch."
        : lamp.version !== r.expected_version
          ? "The lamp changed after this form was filled in."
          : (await recompute(r)) !== r.form_hash
            ? "The form no longer matches its seal."
            : null;
  if (problem) {
    const { status } = await setStatus(env, { requestId: r.id, status: "REJECTED", reason: problem });
    return { ok: false, reason: problem, status };
  }
  return {
    ok: true,
    case: { requestId: r.id, lampId: r.lamp_id, priority: r.priority, fixtures: JSON.parse(r.fixtures) as Fixture[], formHash: r.form_hash },
  };
}

export async function journal(env: Env, a: StoreArgs<"journal">): Promise<null> {
  await run(
    env.DB,
    `INSERT OR IGNORE INTO journal (request_id, run_id, function_id, step_id, attempt, status, event_id, detail, observed_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    a.requestId,
    a.runId,
    a.functionId,
    a.stepId,
    a.attempt,
    a.status,
    a.eventId ?? null,
    a.detail ? JSON.stringify(a.detail).slice(0, 1500) : null,
    now(),
  );
  return null;
}

export async function stamp(env: Env, a: StoreArgs<"stamp">): Promise<StoreResult<"stamp">> {
  const inserted = await run(env.DB, "INSERT OR IGNORE INTO stamps (request_id, stamp, run_id, created_at) VALUES (?,?,?,?)", a.requestId, a.stamp, a.runId, now());
  const total = await one<{ n: number }>(env.DB, "SELECT COUNT(*) AS n FROM stamps WHERE request_id = ?", a.requestId);
  return { inserted: inserted === 1, total: total?.n ?? 0 };
}

export async function consumeFault(env: Env, a: StoreArgs<"consumeFault">): Promise<StoreResult<"consumeFault">> {
  const r = await request(env, a.requestId);
  if (!(JSON.parse(r.fixtures) as Fixture[]).includes(a.fault)) return { fire: false };
  const changed = await run(env.DB, "INSERT OR IGNORE INTO faults (request_id, fault, created_at) VALUES (?,?,?)", a.requestId, a.fault, now());
  return { fire: changed === 1 };
}

export async function openApproval(env: Env, a: StoreArgs<"openApproval">): Promise<StoreResult<"openApproval">> {
  await run(
    env.DB,
    `UPDATE requests SET status = 'WAITING_APPROVAL', approval_nonce = COALESCE(approval_nonce, ?1),
       approval_deadline = COALESCE(approval_deadline, ?2), updated_at = ?3
     WHERE id = ?4 AND ${NOT_TERMINAL}`,
    randomHex(16),
    now() + a.windowSeconds * 1000,
    now(),
    a.requestId,
  );
  const r = await request(env, a.requestId);
  return {
    nonceHash: r.approval_nonce ? await nonceHash(r.id, r.approval_nonce) : "",
    deadline: r.approval_deadline ?? now(),
    status: r.status,
  };
}

export async function approvalState(env: Env, a: StoreArgs<"approvalState">): Promise<StoreResult<"approvalState">> {
  const r = await request(env, a.requestId);
  const state = isTerminal(r.status) ? "closed" : r.approved_at ? "approved" : "pending";
  return { state, status: r.status, deadline: r.approval_deadline };
}

export async function convene(env: Env, a: StoreArgs<"convene">): Promise<StoreResult<"convene">> {
  const r = await request(env, a.requestId);
  if (!r.approved_at) throw new StoreError("conflict", "Departments cannot sit without a countersignature.");
  return setStatus(env, { requestId: a.requestId, status: "DEPARTMENTS" });
}

export async function departmentBrief(env: Env, a: StoreArgs<"departmentBrief">): Promise<StoreResult<"departmentBrief">> {
  const r = await request(env, a.requestId);
  const lamp = await lampOf(env, r.lamp_id);
  return {
    active: !isTerminal(r.status),
    fixtures: JSON.parse(r.fixtures) as Fixture[],
    reason: r.reason,
    formHash: r.form_hash,
    recomputedHash: await recompute(r),
    lampState: lamp.state,
    lampVersion: lamp.version,
    expectedVersion: r.expected_version,
    approvedAt: r.approved_at,
  };
}

export async function attest(env: Env, a: StoreArgs<"attest">): Promise<StoreResult<"attest">> {
  if (!DEPARTMENTS.includes(a.dept)) throw new StoreError("invalid", "No such department.");
  const changed = await run(
    env.DB,
    `INSERT OR IGNORE INTO attestations (request_id, dept, attestation_id, event_id, run_id, outcome, evidence, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE EXISTS (SELECT 1 FROM requests WHERE id = ?1 AND ${NOT_TERMINAL})`,
    a.requestId,
    a.dept,
    a.attestationId,
    a.eventId,
    a.runId,
    a.outcome,
    a.evidence,
    now(),
  );
  return { inserted: changed === 1 };
}

export async function reconcileBatch(env: Env, a: StoreArgs<"reconcileBatch">): Promise<BatchView> {
  const at = now();
  const db = env.DB;
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO batches (id, event_count, new_rows, created_at) VALUES (?,?,0,?)").bind(a.batchId, a.entries.length, at),
    ...a.entries.flatMap((e) => [
      db.prepare("INSERT OR IGNORE INTO ledger (attestation_id, request_id, batch_id, created_at) VALUES (?,?,?,?)").bind(e.attestationId, e.requestId, a.batchId, at),
      db.prepare("UPDATE attestations SET batch_id = ? WHERE attestation_id = ? AND batch_id IS NULL").bind(a.batchId, e.attestationId),
    ]),
    db.prepare("UPDATE batches SET new_rows = (SELECT COUNT(*) FROM ledger WHERE batch_id = ?1) WHERE id = ?1").bind(a.batchId),
  ]);
  const row = (await one<{ id: string; event_count: number; new_rows: number; created_at: number }>(db, "SELECT * FROM batches WHERE id = ?", a.batchId))!;
  return { id: row.id, eventCount: row.event_count, newRows: row.new_rows, createdAt: row.created_at };
}

export async function tally(env: Env, a: StoreArgs<"tally">): Promise<StoreResult<"tally">> {
  const r = await request(env, a.requestId);
  const rows = await all<{ dept: Department; outcome: string; batch_id: string | null }>(
    env.DB,
    "SELECT dept, outcome, batch_id FROM attestations WHERE request_id = ?",
    a.requestId,
  );
  const seen = new Map(rows.map((row) => [row.dept, row]));
  const missing = DEPARTMENTS.filter((d) => !seen.has(d));
  const unreconciled = DEPARTMENTS.filter((d) => seen.has(d) && !seen.get(d)!.batch_id);
  const failed = DEPARTMENTS.filter((d) => seen.get(d)?.outcome === "FAILED");
  return { complete: !missing.length && !unreconciled.length && !failed.length, missing, unreconciled, failed, status: r.status };
}

/** Starts the cooling-off. The ledger decides when it may begin and how long it lasts. */
export async function cooldown(env: Env, a: StoreArgs<"cooldown">): Promise<StoreResult<"cooldown">> {
  const r = await request(env, a.requestId);
  if (r.cooloff_until !== null || isTerminal(r.status)) return { until: r.cooloff_until ?? now(), status: r.status };
  const votes = await tally(env, { requestId: r.id });
  if (r.approved_at === null || !votes.complete) {
    throw new StoreError("conflict", "The cooling-off cannot begin until the countersignature and all four departments are on file.");
  }
  const long = (JSON.parse(r.fixtures) as Fixture[]).includes("long-cooling");
  const seconds = long ? TIMINGS.longCoolingSeconds : TIMINGS.coolingSeconds;
  await run(
    env.DB,
    `UPDATE requests SET status = 'COOLDOWN', cooloff_until = COALESCE(cooloff_until, ?1), updated_at = ?2
     WHERE id = ?3 AND status IN ('DEPARTMENTS','COOLDOWN')`,
    now() + seconds * 1000,
    now(),
    r.id,
  );
  const after = await request(env, r.id);
  return { until: after.cooloff_until ?? now(), status: after.status };
}

/** Grades a notice against the filed facts, and only after the cooling-off. */
export async function recordNotice(env: Env, a: StoreArgs<"recordNotice">): Promise<NoticeVerdict> {
  const r = await request(env, a.requestId);
  if (r.notice) return (JSON.parse(r.notice) as NoticeView).verdict;
  const text = a.notice.text.slice(0, 1200);
  const verdict = scoreNotice(text, {
    caseRef: caseNumber(r.id),
    reason: r.reason,
    lampState: "ON",
    countersigned: r.approved_at !== null,
  });
  const changed = await run(
    env.DB,
    `UPDATE requests SET notice = ?1, updated_at = ?2
     WHERE id = ?3 AND notice IS NULL AND status = 'EVALUATING' AND cooloff_until IS NOT NULL AND cooloff_until <= ?2`,
    JSON.stringify({ ...a.notice, text, verdict }),
    now(),
    r.id,
  );
  if (changed !== 1) {
    const current = await request(env, r.id);
    if (current.notice) return (JSON.parse(current.notice) as NoticeView).verdict;
    throw new StoreError("conflict", "A notice is graded only after the cooling-off has elapsed.");
  }
  return verdict;
}

export const effectOf = async (env: Env, requestId: string): Promise<EffectView | null> => {
  const e = await one<{ request_id: string; lamp_id: string; before_version: number; after_version: number; resulting_state: "OFF"; committed_at: number; run_id: string }>(
    env.DB,
    "SELECT * FROM effects WHERE request_id = ?",
    requestId,
  );
  return e
    ? { requestId: e.request_id, lampId: e.lamp_id, beforeVersion: e.before_version, afterVersion: e.after_version, resultingState: e.resulting_state, committedAt: e.committed_at, runId: e.run_id }
    : null;
};

/**
 * The only path that turns a lamp off. All conditions are re-checked inside one
 * D1 transaction, so neither a concurrent case, a late cancellation nor a retry
 * can produce a second effect.
 */
export async function commit(env: Env, a: StoreArgs<"commit">): Promise<Verdict> {
  const existing = await effectOf(env, a.requestId);
  if (existing) return { committed: true, effect: existing };

  const r = await request(env, a.requestId);
  const intact = (await recompute(r)) === r.form_hash;
  const at = now();
  const db = env.DB;
  if (intact) {
    await db.batch([
      db.prepare(
        `UPDATE requests SET status = 'COMMITTING', updated_at = ?1
         WHERE id = ?2 AND status IN ('EVALUATING','COMMITTING') AND cancelled_at IS NULL`,
      ).bind(at, r.id),
      db.prepare(
        `UPDATE lamps SET state = 'OFF', version = version + 1, last_commit_request = ?1, updated_at = ?2
         WHERE id = ?3 AND state = 'ON' AND EXISTS (
           SELECT 1 FROM requests q WHERE q.id = ?1 AND q.lamp_id = lamps.id AND q.status = 'COMMITTING'
             AND q.cancelled_at IS NULL AND q.approved_at IS NOT NULL AND q.deadline > ?2
             AND q.cooloff_until IS NOT NULL AND q.cooloff_until <= ?2 AND q.notice IS NOT NULL
             AND q.expected_version = lamps.version AND q.form_hash = ?4
             AND (SELECT COUNT(*) FROM attestations t WHERE t.request_id = q.id
                    AND t.outcome = 'PASSED' AND t.batch_id IS NOT NULL) = ?5)`,
      ).bind(r.id, at, r.lamp_id, r.form_hash, DEPARTMENTS.length),
      db.prepare(
        `INSERT OR IGNORE INTO effects (idempotency_key, request_id, lamp_id, before_version, after_version, resulting_state, committed_at, run_id)
         SELECT 'switch-off:' || ?1, ?1, id, version - 1, version, state, ?2, ?3 FROM lamps WHERE id = ?4 AND last_commit_request = ?1`,
      ).bind(r.id, at, a.runId, r.lamp_id),
      db.prepare(
        `UPDATE requests SET status = 'COMPLETED', status_reason = 'The lamp is off.', completed_at = ?1, updated_at = ?1
         WHERE id = ?2 AND status = 'COMMITTING' AND EXISTS (SELECT 1 FROM effects e WHERE e.request_id = requests.id)`,
      ).bind(at, r.id),
    ]);
  }

  const effect = await effectOf(env, r.id);
  if (effect) return { committed: true, effect };

  const current = await request(env, r.id);
  if (isTerminal(current.status)) {
    return { committed: false, status: current.status, reason: current.status_reason ?? current.status };
  }
  const lamp = await lampOf(env, r.lamp_id);
  const votes = await tally(env, { requestId: r.id });
  const [status, reason]: [CaseStatus, string] = !intact
    ? ["BLOCKED", "The form no longer matches its seal."]
    : lamp.state === "OFF" || lamp.version !== r.expected_version
      ? ["SUPERSEDED", "Another application switched this lamp off first."]
      : r.deadline <= at
        ? ["EXPIRED", "The case ran past its deadline."]
        : !votes.complete
          ? ["BLOCKED", "The departmental record is incomplete."]
          : current.cooloff_until === null || current.cooloff_until > at
            ? ["BLOCKED", "The cooling-off period has not been served."]
            : current.notice === null
              ? ["BLOCKED", "No official notice has been written and graded."]
              : ["BLOCKED", "The application is not authorised to reach the lever."];
  const final = await setStatus(env, { requestId: r.id, status, reason });
  return { committed: false, status: final.status, reason };
}

export async function writePreview(env: Env, a: StoreArgs<"writePreview">): Promise<null> {
  const draft = await one<{ operator: number }>(env.DB, "SELECT s.operator FROM drafts d JOIN sessions s ON s.id = d.session_id WHERE d.id = ?", a.draftId);
  if (draft) await spend(env, COSTS.preview, draft.operator === 1);
  await run(
    env.DB,
    `UPDATE drafts SET previews = previews + 1,
       preview_text = CASE WHEN ?1 >= preview_revision THEN ?2 ELSE preview_text END,
       preview_run_id = CASE WHEN ?1 >= preview_revision THEN ?3 ELSE preview_run_id END,
       preview_revision = MAX(preview_revision, ?1)
     WHERE id = ?4 AND (preview_run_id IS NULL OR preview_run_id != ?3)`,
    a.revision,
    a.text,
    a.runId,
    a.draftId,
  );
  return null;
}

export async function drillMark(env: Env, a: StoreArgs<"drillMark">): Promise<null> {
  // Bounded: a drill can only ever record a few dozen marks.
  if (!(await take(env.DB, `marks:${a.drillId}`, 60, now() + 172_800_000))) return null;
  await run(
    env.DB,
    "INSERT OR IGNORE INTO drill_marks (drill_id, label, run_id, function_id, detail, sent_at, started_at) VALUES (?,?,?,?,?,?,?)",
    a.drillId,
    a.label,
    a.runId,
    a.functionId,
    JSON.stringify(a.detail),
    a.sentAt,
    now(),
  );
  return null;
}

