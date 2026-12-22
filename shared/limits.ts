/**
 * Public admission. Every figure here can be set on the Worker
 * (`vars` in worker/wrangler.jsonc) and each is clamped to its ceiling, so a
 * typing mistake cannot make anything unlimited.
 *
 * The month's allowance on Inngest's free plan is 50,000 executions. One case
 * that runs to the end was measured at 51 (evidence/cloud/executions.json).
 */
const setting = (fallback: number, ceiling: number) => ({ fallback, ceiling });

export const SETTINGS = {
  /** Desks opened by the public in one UTC day. A desk alone costs no executions. */
  PUBLIC_SESSIONS_PER_DAY: setting(400, 2000),
  SESSIONS_PER_ADDRESS_PER_HOUR: setting(8, 30),
  /** Estimated executions the public may start in one UTC day. */
  PUBLIC_EXECUTIONS_PER_DAY: setting(4000, 6000),
  EXECUTIONS_PER_ADDRESS_PER_DAY: setting(1000, 2000),
  /**
   * Held back for someone who arrives after the day's allowance has gone, so a
   * late visitor (or a judge) can still file. Off unless set on the Worker.
   */
  JUDGE_RESERVE_PER_DAY: setting(0, 2000),
  /** Desks held back the same way, one to an address. */
  RESERVED_SESSIONS_PER_DAY: setting(0, 200),
  /** The month's hard stop. Nothing new starts for the public beyond it. */
  PUBLIC_EXECUTION_CUTOFF: setting(45_000, 47_000),
  /** The owner's own runs stop here, leaving Inngest's last executions unused. */
  OPERATOR_EXECUTION_CUTOFF: setting(48_000, 49_000),
} as const;

export type Limits = Record<keyof typeof SETTINGS, number>;

export function limits(env: object): Limits {
  const source = env as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(SETTINGS).map(([name, { fallback, ceiling }]) => {
      const raw = source[name];
      const value = typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "") ? Number(raw) : NaN;
      return [name, Number.isInteger(value) && value >= 0 ? Math.min(value, ceiling) : fallback];
    }),
  ) as Limits;
}

/** The most one address may take from the reserve: one case and the drafting of it. */
export const RESERVE_SHARE = 100;

/** Executions charged when something is admitted, rounded up from what was measured. */
export const COSTS = {
  case: 65,
  /** One debounced preview run, reserved when the edit that opens it is saved. */
  preview: 3,
  "debounce-burst": 5,
  "queue-priority": 20,
  "batch-flood": 15,
  "notice-bench": 80,
  "replay-filing": 5,
} as const;

export const utcDay = (at: number) => new Date(at).toISOString().slice(0, 10);
export const nextUtcDay = (at: number) => Math.floor(at / 86_400_000) * 86_400_000 + 86_400_000;
