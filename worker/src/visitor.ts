/** Operations a visitor causes. Every one checks who is asking first. */
import { canonical, formHash, randomHex, sha256 } from "../../shared/canonical";
import type { Actor, CaseSummary, DeskView, DraftView, DrillView, StoreArgs, StoreResult } from "../../shared/contract";
import { BUDGET, type CaseStatus, type Fixture, type Priority, REASON_MAX, TIMINGS } from "../../shared/domain";
import { COSTS, limits, utcDay } from "../../shared/limits";
import { safeEqual } from "./auth";
import { charge, reservePreview } from "./budget";
import { all, type Env, NOT_TERMINAL, now, one, run, StoreError, take } from "./db";

type SessionRow = { id: string; token_hash: string; lamp_id: string; draft_id: string; operator: number; expires_at: number };

export async function session(env: Env, actor: Actor): Promise<SessionRow> {
  const row = await one<SessionRow>(env.DB, "SELECT * FROM sessions WHERE id = ?", actor?.sessionId ?? "");
  if (!row || !(await safeEqual(row.token_hash, await sha256(actor.token ?? "")))) {
    throw new StoreError("unauthorized", "This desk belongs to another visitor, or your session has ended.");
  }
  if (row.expires_at < now()) throw new StoreError("unauthorized", "This guest session has expired. Open a new desk.");
  return row;
}

const isOperator = async (env: Env, key: string | undefined) =>
  Boolean(env.OPERATOR_KEY && key && (await safeEqual(env.OPERATOR_KEY, key)));

async function writeRate(env: Env, addressKey: string) {
  const minute = Math.floor(now() / 60_000);
  if (!(await take(env.DB, `writes:${addressKey}:${minute}`, BUDGET.writesPerAddressPerMinute, now() + 120_000))) {
    throw new StoreError("rate_limited", "Too many requests from this address. The clerk needs a minute.");
  }
}

/** Removes a few expired sessions each time a new one is made. Exhibits are kept. */
async function sweep(env: Env) {
  const stale = await all<{ id: string }>(
    env.DB,
    `SELECT id FROM sessions s WHERE expires_at < ?
     AND NOT EXISTS (SELECT 1 FROM requests r WHERE r.session_id = s.id AND r.exhibit_title IS NOT NULL)
     LIMIT 5`,
    now(),
  );
  for (const { id } of stale) {
    const cases = "SELECT id FROM requests WHERE session_id = ?1";
    await env.DB.batch(
      [
        `DELETE FROM stamps WHERE request_id IN (${cases})`,
        `DELETE FROM faults WHERE request_id IN (${cases})`,
        `DELETE FROM attestations WHERE request_id IN (${cases})`,
        `DELETE FROM ledger WHERE request_id IN (${cases})`,
        `DELETE FROM journal WHERE request_id IN (${cases})`,
        `DELETE FROM effects WHERE request_id IN (${cases})`,
        `DELETE FROM native_runs WHERE request_id IN (${cases})`,
        `DELETE FROM receipts WHERE request_id IN (${cases})`,
        "DELETE FROM drill_marks WHERE drill_id IN (SELECT id FROM drills WHERE session_id = ?1)",
        "DELETE FROM drills WHERE session_id = ?1",
        "DELETE FROM submissions WHERE session_id = ?1",
        "DELETE FROM requests WHERE session_id = ?1",
        "DELETE FROM drafts WHERE session_id = ?1",
        "DELETE FROM lamps WHERE session_id = ?1",
        "DELETE FROM sessions WHERE id = ?1",
      ].map((sql) => env.DB.prepare(sql).bind(id)),
    );
  }
  await run(env.DB, "DELETE FROM counters WHERE expires_at < ?", now());
}

export async function createSession(env: Env, args: StoreArgs<"createSession">): Promise<StoreResult<"createSession">> {
  const operator = await isOperator(env, args.operatorKey);
  if (!operator) {
    const at = now();
    const hour = Math.floor(at / 3_600_000);
    const set = limits(env);
    if (!(await take(env.DB, `sessions:addr:${args.addressKey}:${hour}`, set.SESSIONS_PER_ADDRESS_PER_HOUR, at + 7_200_000))) {
      throw new StoreError("rate_limited", "This address has opened several desks already. Try again within the hour.");
    }
    const today = `sessions:public:${utcDay(at)}`;
    const admit = (most: number) => take(env.DB, today, most, at + 172_800_000);
    // Past the day's figure, an address's first desk can still come from the reserve.
    const reserve = async () =>
      set.RESERVED_SESSIONS_PER_DAY > 0 &&
      (await take(env.DB, `sessions:reserve:${args.addressKey}:${utcDay(at)}`, 1, at + 172_800_000)) &&
      (await admit(set.PUBLIC_SESSIONS_PER_DAY + set.RESERVED_SESSIONS_PER_DAY));
    if (set.PUBLIC_SESSIONS_PER_DAY < 1 || !((await admit(set.PUBLIC_SESSIONS_PER_DAY)) || (await reserve()))) {
      throw new StoreError("budget_exhausted", "The Department has seen all of today's visitors. It reopens at 00:00 UTC. The public exhibits remain open.");
    }
  }
  await sweep(env);

  const sessionId = `ses_${randomHex(12)}`;
  const lampId = `lamp_${randomHex(8)}`;
  const draftId = `drf_${randomHex(8)}`;
  const token = randomHex(32);
  const at = now();
  const expiresAt = at + TIMINGS.sessionHours * 3_600_000;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sessions (id, token_hash, lamp_id, draft_id, operator, created_at, expires_at) VALUES (?,?,?,?,?,?,?)")
      .bind(sessionId, await sha256(token), lampId, draftId, operator ? 1 : 0, at, expiresAt),
    env.DB.prepare("INSERT INTO lamps (id, session_id, state, version, updated_at) VALUES (?,?,'ON',1,?)").bind(lampId, sessionId, at),
    env.DB.prepare("INSERT INTO drafts (id, session_id, updated_at) VALUES (?,?,?)").bind(draftId, sessionId, at),
  ]);
  return { sessionId, token, lampId, expiresAt };
}

type DraftRow = { id: string; revision: number; reason: string; preview_revision: number; preview_text: string | null; preview_run_id: string | null; edits: number; previews: number; updated_at: number };

const draftView = (d: DraftRow): DraftView => ({
  id: d.id,
  revision: d.revision,
  reason: d.reason,
  previewRevision: d.preview_revision,
  previewText: d.preview_text,
  previewRunId: d.preview_run_id,
  edits: d.edits,
  previews: d.previews,
});

const readDraft = async (env: Env, id: string) => (await one<DraftRow>(env.DB, "SELECT * FROM drafts WHERE id = ?", id))!;

export async function desk(env: Env, { actor }: StoreArgs<"desk">): Promise<DeskView> {
  const s = await session(env, actor);
  const lamp = (await one<{ id: string; state: "ON" | "OFF"; version: number }>(env.DB, "SELECT id, state, version FROM lamps WHERE id = ?", s.lamp_id))!;
  const cases = await all<{ id: string; status: CaseStatus; priority: Priority; fixtures: string; created_at: number }>(
    env.DB,
    "SELECT id, status, priority, fixtures, created_at FROM requests WHERE session_id = ? ORDER BY created_at DESC",
    s.id,
  );
  const drills = await one<{ n: number }>(env.DB, "SELECT COUNT(*) AS n FROM drills WHERE session_id = ?", s.id);
  return {
    sessionId: s.id,
    expiresAt: s.expires_at,
    lamp,
    draft: draftView(await readDraft(env, s.draft_id)),
    cases: cases.map((c): CaseSummary => ({ id: c.id, status: c.status, priority: c.priority, fixtures: JSON.parse(c.fixtures) as Fixture[], createdAt: c.created_at })),
    casesLeft: Math.max(0, BUDGET.casesPerSession - cases.length),
    drillsLeft: Math.max(0, BUDGET.drillsPerSession - (drills?.n ?? 0)),
  };
}

export async function editDraft(env: Env, args: StoreArgs<"editDraft">): Promise<DraftView & { announce: boolean }> {
  const s = await session(env, args.actor);
  await writeRate(env, args.addressKey);
  if (typeof args.reason !== "string" || args.reason.length > REASON_MAX) {
    throw new StoreError("invalid", `The reason must be at most ${REASON_MAX} characters.`);
  }
  const current = await readDraft(env, s.draft_id);
  // A repeat of the last save: the clerk was told, or refused, the first time.
  if (args.revision === current.revision && args.reason === current.reason) return { ...draftView(current), announce: false };
  if (args.revision !== current.revision + 1) {
    throw new StoreError("conflict", `Stale draft revision. The desk holds revision ${current.revision}.`);
  }
  if (!(await take(env.DB, `edits:${s.id}`, BUDGET.editsPerSession, s.expires_at))) {
    throw new StoreError("budget_exhausted", "This desk has used all its draft revisions.");
  }
  const changed = await run(
    env.DB,
    "UPDATE drafts SET revision = ?1, reason = ?2, edits = edits + 1, updated_at = ?3 WHERE id = ?4 AND revision = ?1 - 1",
    args.revision,
    args.reason,
    now(),
    s.draft_id,
  );
  if (changed !== 1) throw new StoreError("conflict", "Another edit arrived first.");
  // The preview clerk is only told when the allowances have room for the run it would open.
  const announce =
    args.reason.trim() !== "" &&
    (await reservePreview(env, { draftId: s.draft_id, lastEditAt: current.updated_at, operator: s.operator === 1, addressKey: args.addressKey }));
  return { ...draftView(await readDraft(env, s.draft_id)), announce };
}

type Filed = { id: string; lamp_id: string; form_hash: string; priority: Priority };

const submitted = (env: Env, sessionId: string, key: string) =>
  one<Filed>(
    env.DB,
    "SELECT r.id, r.lamp_id, r.form_hash, r.priority FROM submissions s JOIN requests r ON r.id = s.request_id WHERE s.session_id = ? AND s.key = ?",
    sessionId,
    key,
  );

const filedView = (f: Filed, repeated: boolean): StoreResult<"createCase"> => ({
  requestId: f.id,
  lampId: f.lamp_id,
  formHash: f.form_hash,
  priority: f.priority,
  repeated,
});

export async function createCase(env: Env, args: StoreArgs<"createCase">): Promise<StoreResult<"createCase">> {
  const s = await session(env, args.actor);
  await writeRate(env, args.addressKey);
  const requestId = `req_${randomHex(16)}`;
  const key = args.key ?? requestId;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new StoreError("invalid", "That submission key is not acceptable.");
  const earlier = await submitted(env, s.id, key);
  if (earlier) return filedView(earlier, true);

  const fixtures = [...new Set(args.fixtures)];
  const draft = await readDraft(env, s.draft_id);
  if (args.revision !== draft.revision) throw new StoreError("conflict", `Stale draft revision. The desk holds revision ${draft.revision}.`);
  if (!draft.reason.trim() && !fixtures.includes("invalid-form")) throw new StoreError("invalid", "State a reason before filing.");
  let lampId = s.lamp_id;
  if (fixtures.includes("already-off")) {
    // A real lamp that is really off: the broom cupboard's.
    lampId = `${s.lamp_id}_cupboard`;
    await run(env.DB, "INSERT OR IGNORE INTO lamps (id, session_id, state, version, updated_at) VALUES (?,?,'OFF',1,?)", lampId, s.id, now());
  }
  const lamp = (await one<{ version: number }>(env.DB, "SELECT version FROM lamps WHERE id = ?", lampId))!;

  const reason = fixtures.includes("invalid-form") ? "" : draft.reason.trim();
  const priority: Priority = args.priority === "urgent" ? "urgent" : "routine";
  const hash = await formHash({
    requestId,
    lampId,
    expectedVersion: lamp.version,
    draftId: draft.id,
    draftRevision: draft.revision,
    reason,
    priority,
    action: "switch-off",
  });
  const previewed = draft.preview_revision === draft.revision && draft.revision > 0;
  const at = now();
  const operator = s.operator === 1;
  const pool = operator ? "cases:operator" : `cases:public:${utcDay(at)}`;
  const budget = await charge(env, { cost: COSTS.case, operator, addressKey: args.addressKey });
  const db = env.DB;
  // One transaction: the key is claimed, the desk limit and the budget are
  // checked and the case is filed together, so simultaneous submissions cannot
  // slip past any of them.
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO submissions (session_id, key, request_id) VALUES (?,?,?)").bind(s.id, key, requestId),
    db.prepare(
      `INSERT INTO requests (id, session_id, lamp_id, draft_id, draft_revision, reason, form_hash, expected_version,
         priority, fixtures, preview_status, preview_run_id, status, deadline, created_at, updated_at)
       SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'SUBMITTED',?13,?14,?14
       WHERE EXISTS (SELECT 1 FROM submissions WHERE session_id = ?2 AND key = ?15 AND request_id = ?1)
         AND (SELECT COUNT(*) FROM requests WHERE session_id = ?2) < ?16
         AND ${budget.fits}`,
    ).bind(
      requestId, s.id, lampId, draft.id, draft.revision, reason, hash, lamp.version, priority, canonical(fixtures),
      previewed ? "previewed" : "skipped", previewed ? draft.preview_run_id : null,
      at + TIMINGS.caseDeadlineSeconds * 1000, at, key, BUDGET.casesPerSession,
    ),
    db.prepare(
      `INSERT INTO counters (key, value, expires_at) SELECT ?1, 1, ?3 WHERE EXISTS (SELECT 1 FROM requests WHERE id = ?2)
       ON CONFLICT (key) DO UPDATE SET value = value + 1`,
    ).bind(pool, requestId, operator ? null : at + 172_800_000),
    ...budget.record("requests", requestId),
    db.prepare(
      "DELETE FROM submissions WHERE session_id = ?1 AND key = ?2 AND request_id = ?3 AND NOT EXISTS (SELECT 1 FROM requests WHERE id = ?3)",
    ).bind(s.id, key, requestId),
  ]);

  const winner = await submitted(env, s.id, key);
  if (winner) return filedView(winner, winner.id !== requestId);
  const count = await one<{ n: number }>(env.DB, "SELECT COUNT(*) AS n FROM requests WHERE session_id = ?", s.id);
  throw new StoreError(
    "budget_exhausted",
    (count?.n ?? 0) >= BUDGET.casesPerSession
      ? `A desk may file ${BUDGET.casesPerSession} cases. Open a new desk to file more.`
      : `${(await budget.refusal()) ?? "The case could not be filed."} The public exhibits remain open.`,
  );
}

const owned = async (env: Env, actor: Actor, requestId: string) => {
  const s = await session(env, actor);
  const row = await one<{ id: string; status: CaseStatus; approval_nonce: string | null; approved_at: number | null; notice: string | null; feedback: number | null }>(
    env.DB,
    "SELECT id, status, approval_nonce, approved_at, notice, feedback FROM requests WHERE id = ? AND session_id = ?",
    requestId,
    s.id,
  );
  if (!row) throw new StoreError("not_found", "No such case on your desk.");
  return row;
};

export const nonceHash = async (requestId: string, nonce: string) => (await sha256(`${requestId}:${nonce}`)).slice(0, 32);

export async function approve(env: Env, args: StoreArgs<"approve">): Promise<StoreResult<"approve">> {
  await owned(env, args.actor, args.requestId);
  await writeRate(env, args.addressKey);
  const changed = await run(
    env.DB,
    `UPDATE requests SET approved_at = ?1, updated_at = ?1
     WHERE id = ?2 AND status = 'WAITING_APPROVAL' AND approval_nonce = ?3 AND approved_at IS NULL
       AND approval_deadline > ?1 AND cancelled_at IS NULL`,
    now(),
    args.requestId,
    String(args.nonce),
  );
  const row = await owned(env, args.actor, args.requestId);
  const repeated = changed !== 1 && row.approved_at !== null && row.approval_nonce === args.nonce;
  if (changed !== 1 && !repeated) {
    throw new StoreError("conflict", "That countersignature does not match an open window on this case.");
  }
  return { approved: true, nonceHash: await nonceHash(args.requestId, String(args.nonce)), repeated };
}

export async function cancel(env: Env, args: StoreArgs<"cancel">): Promise<StoreResult<"cancel">> {
  await owned(env, args.actor, args.requestId);
  await writeRate(env, args.addressKey);
  // One conditional write: either this wins, or the lever already did.
  const changed = await run(
    env.DB,
    `UPDATE requests SET status = 'CANCELED', status_reason = 'Withdrawn by the applicant.',
       cancelled_at = ?1, completed_at = ?1, updated_at = ?1
     WHERE id = ?2 AND ${NOT_TERMINAL}
       AND NOT EXISTS (SELECT 1 FROM effects e WHERE e.request_id = requests.id)`,
    now(),
    args.requestId,
  );
  const row = await owned(env, args.actor, args.requestId);
  return { cancelled: row.status === "CANCELED", status: row.status, repeated: changed !== 1 && row.status === "CANCELED" };
}

export async function feedback(env: Env, args: StoreArgs<"feedback">): Promise<StoreResult<"feedback">> {
  const row = await owned(env, args.actor, args.requestId);
  if (!row.notice) throw new StoreError("conflict", "No notice has been issued for this case yet.");
  const changed = await run(env.DB, "UPDATE requests SET feedback = ? WHERE id = ? AND feedback IS NULL", args.liked ? 1 : 0, args.requestId);
  if (changed !== 1) throw new StoreError("conflict", "You have already rated this notice.");
  const notice = JSON.parse(row.notice) as { runId: string; experimentRef: { experimentName: string; variant: string } | null };
  return { runId: notice.runId, experimentRef: notice.experimentRef };
}

export async function createDrill(env: Env, args: StoreArgs<"createDrill">): Promise<StoreResult<"createDrill">> {
  const s = await session(env, args.actor);
  await writeRate(env, args.addressKey);
  const operator = s.operator === 1;
  const budget = await charge(env, { cost: COSTS[args.kind], operator, addressKey: args.addressKey });
  const drillId = `drl_${randomHex(10)}`;
  const db = env.DB;
  await db.batch([
    db.prepare(
      `INSERT INTO drills (id, session_id, kind, detail, created_at)
       SELECT ?1,?2,?3,?4,?5
       WHERE (SELECT COUNT(*) FROM drills WHERE session_id = ?2) < ?6
         AND ${budget.fits}`,
    ).bind(drillId, s.id, args.kind, canonical(args.detail), now(), BUDGET.drillsPerSession),
    db.prepare(
      `INSERT INTO counters (key, value, expires_at) SELECT ?1, 1, ?3 WHERE EXISTS (SELECT 1 FROM drills WHERE id = ?2)
       ON CONFLICT (key) DO UPDATE SET value = value + 1`,
    ).bind(operator ? "drills:operator" : `drills:public:${utcDay(now())}`, drillId, operator ? null : now() + 172_800_000),
    ...budget.record("drills", drillId),
  ]);
  if (!(await one(env.DB, "SELECT 1 FROM drills WHERE id = ?", drillId))) {
    throw new StoreError("budget_exhausted", (await budget.refusal()) ?? "This desk has no drills left. Open a new desk for more.");
  }
  return { drillId };
}

export async function drills(env: Env, { actor }: StoreArgs<"drills">): Promise<DrillView[]> {
  const s = await session(env, actor);
  const rows = await all<{ id: string; kind: DrillView["kind"]; detail: string; created_at: number }>(
    env.DB,
    "SELECT * FROM drills WHERE session_id = ? ORDER BY created_at DESC LIMIT 6",
    s.id,
  );
  return Promise.all(
    rows.map(async (d) => {
      const marks = await all<{ label: string; run_id: string; function_id: string; detail: string; sent_at: number; started_at: number }>(
        env.DB,
        "SELECT * FROM drill_marks WHERE drill_id = ? ORDER BY started_at, label",
        d.id,
      );
      const batches = await all<{ id: string; event_count: number; new_rows: number; created_at: number }>(
        env.DB,
        "SELECT * FROM batches WHERE id IN (SELECT batch_id FROM ledger WHERE request_id = ?) ORDER BY created_at",
        d.id,
      );
      const detail = JSON.parse(d.detail) as Record<string, unknown>;
      return {
        id: d.id,
        kind: d.kind,
        createdAt: d.created_at,
        detail,
        marks: marks.map((m) => ({
          label: m.label,
          runId: m.run_id,
          functionId: m.function_id,
          detail: JSON.parse(m.detail) as Record<string, unknown>,
          sentAt: m.sent_at,
          startedAt: m.started_at,
        })),
        batches: batches.map((b) => ({ id: b.id, eventCount: b.event_count, newRows: b.new_rows, createdAt: b.created_at })),
        edits: d.kind === "debounce-burst" ? Number(detail.edits ?? 0) : 0,
        previews: d.kind === "debounce-burst" ? marks.length : 0,
      };
    }),
  );
}

