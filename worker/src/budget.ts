/**
 * The execution budget. Three fences (with a small reserve behind the first), all checked inside the transaction that
 * admits a case or a drill: the public's allowance for the day, one address's
 * share of it, and the month's hard stop. The last uses Inngest's reported
 * usage plus everything admitted since that report, so it still holds when the
 * report is late or missing.
 */
import { COSTS, limits, RESERVE_SHARE, utcDay } from "../../shared/limits";
import { type Env, now, one } from "./db";

export type Usage = { executions: number; limit: number; at: number };

/** Admitted since Inngest last reported a new figure. */
export const UNREPORTED = "spend:unreported";

export const dayKey = (at = now()) => `spend:public:${utcDay(at)}`;
const addressSpendKey = (addressKey: string, at = now()) => `spend:addr:${addressKey}:${utcDay(at)}`;

export async function readUsage(env: Env): Promise<Usage | null> {
  const row = await one<{ value: string }>(env.DB, "SELECT value FROM meta WHERE key = 'usage'");
  return row ? (JSON.parse(row.value) as Usage) : null;
}

/** Executions the month still has room for, before counting unreported spend. */
export function monthRoom(env: Env, usage: Usage | null, operator: boolean) {
  const set = limits(env);
  const cutoff = operator ? set.OPERATOR_EXECUTION_CUTOFF : set.PUBLIC_EXECUTION_CUTOFF;
  const thisMonth = usage && utcDay(usage.at).slice(0, 7) === utcDay(now()).slice(0, 7);
  const ceiling = usage ? Math.min(cutoff, usage.limit) : cutoff;
  return ceiling - (thisMonth ? usage.executions : 0);
}

type Charge = { cost: number; operator: boolean; addressKey: string };

/**
 * SQL that is true only while the charge fits, and the statements that record
 * it once the row it pays for exists. Both belong in one `batch`.
 */
export async function charge(env: Env, { cost, operator, addressKey }: Charge) {
  const set = limits(env);
  const room = monthRoom(env, await readUsage(env), operator);
  const at = now();
  const day = dayKey(at);
  const address = addressSpendKey(addressKey, at);
  const spent = (key: string) => `COALESCE((SELECT value FROM counters WHERE key = '${key}'), 0)`;
  // Keys are built here from a date and a hex digest; numbers are our own.
  if (!/^[a-zA-Z0-9:_-]+$/.test(address)) throw new Error("unexpected address key");
  const fits = [`${spent(UNREPORTED)} + ${cost} <= ${Math.trunc(room)}`];
  if (!operator) {
    const open = `${spent(day)} + ${cost} <= ${set.PUBLIC_EXECUTIONS_PER_DAY}`;
    const held = `${spent(day)} + ${cost} <= ${set.PUBLIC_EXECUTIONS_PER_DAY + set.JUDGE_RESERVE_PER_DAY} AND ${spent(address)} + ${cost} <= ${RESERVE_SHARE}`;
    fits.push(set.JUDGE_RESERVE_PER_DAY ? `(${open} OR (${held}))` : open);
    fits.push(`${spent(address)} + ${cost} <= ${set.EXECUTIONS_PER_ADDRESS_PER_DAY}`);
  }
  const keys: Array<[string, number | null]> = operator
    ? [[UNREPORTED, null]]
    : [[UNREPORTED, null], [day, at + 172_800_000], [address, at + 172_800_000]];
  return {
    fits: fits.join(" AND "),
    record: (paidFor: string, id: string) =>
      keys.map(([key, expires]) =>
        env.DB.prepare(
          `INSERT INTO counters (key, value, expires_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM ${paidFor} WHERE id = ?4)
           ON CONFLICT (key) DO UPDATE SET value = value + ?2`,
        ).bind(key, cost, expires, id),
      ),
    /** Why a charge did not fit, in words for the person refused. */
    async refusal() {
      const read = async (key: string) => (await one<{ value: number }>(env.DB, "SELECT value FROM counters WHERE key = ?", key))?.value ?? 0;
      if ((await read(UNREPORTED)) + cost > room) return "This month's free execution allowance is spent.";
      if (!operator && (await read(day)) + cost > set.PUBLIC_EXECUTIONS_PER_DAY) {
        const reserved =
          (await read(day)) + cost <= set.PUBLIC_EXECUTIONS_PER_DAY + set.JUDGE_RESERVE_PER_DAY && (await read(address)) + cost <= RESERVE_SHARE;
        if (!reserved) return "Today's public allowance is spent. It reopens at 00:00 UTC.";
      }
      if (!operator && (await read(address)) + cost > set.EXECUTIONS_PER_ADDRESS_PER_DAY) return "This address has used its share for today. It reopens at 00:00 UTC.";
      return null;
    },
  };
}

/** Just inside the preview clerk's debounce (2 s quiet, 10 s at most), so a charge is never missed. */
const PREVIEW_QUIET_MS = 1_500;
const PREVIEW_WINDOW_MS = 9_000;

/**
 * Pays, in advance, for the preview run an edit is about to open. Edits the same
 * debounce window will swallow are already paid for. False when the day, the
 * address or the month has no room: the draft is still saved, the clerk is not told.
 */
export async function reservePreview(env: Env, a: { draftId: string; lastEditAt: number; operator: boolean; addressKey: string }) {
  const at = now();
  const window = `preview:since:${a.draftId}`;
  const since = (await one<{ value: number }>(env.DB, "SELECT value FROM counters WHERE key = ?", window))?.value ?? 0;
  if (since && at - a.lastEditAt < PREVIEW_QUIET_MS && at - since < PREVIEW_WINDOW_MS) return true;
  const budget = await charge(env, { cost: COSTS.preview, operator: a.operator, addressKey: a.addressKey });
  const [opened] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO counters (key, value, expires_at) SELECT ?1, ?2, ?3 WHERE ${budget.fits}
       ON CONFLICT (key) DO UPDATE SET value = ?2, expires_at = ?3`,
    ).bind(window, at, at + 172_800_000),
    ...budget.record(`(SELECT key AS id FROM counters WHERE value = ${at})`, window),
  ]);
  return opened!.meta.changes === 1;
}
