export const DEPARTMENTS = ["seal", "energy", "paper", "clerk"] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const DEPARTMENT_NAMES: Record<Department, string> = {
  seal: "Office of Seals",
  energy: "Bureau of Spare Watts",
  paper: "Paper Inspectorate",
  clerk: "Clerk of Countersignatures",
};

export const CASE_STATUSES = [
  "SUBMITTED",
  "VALIDATING",
  "AUDITING",
  "WAITING_APPROVAL",
  "DEPARTMENTS",
  "COOLDOWN",
  "EVALUATING",
  "COMMITTING",
  "COMPLETED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
  "BLOCKED",
  "FAILED",
  "SUPERSEDED",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const TERMINAL_STATUSES = [
  "COMPLETED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
  "BLOCKED",
  "FAILED",
  "SUPERSEDED",
] as const satisfies readonly CaseStatus[];

export const isTerminal = (status: CaseStatus) =>
  (TERMINAL_STATUSES as readonly string[]).includes(status);

/** The only adverse conditions a visitor can ask for. Nothing else is accepted. */
export const FIXTURES = [
  "stamp-outage",
  "invalid-form",
  "already-off",
  "short-window",
  "long-cooling",
  "lost-department",
  "absent-department",
  "slow-lever",
] as const;
export type Fixture = (typeof FIXTURES)[number];

/** Drills exercise one native control without opening a case. */
export const DRILLS = ["debounce-burst", "queue-priority", "batch-flood", "notice-bench", "replay-filing"] as const;
export type DrillKind = (typeof DRILLS)[number];

export type Priority = "routine" | "urgent";

export const REASON_MAX = 200;

export const TIMINGS = {
  approvalWindowSeconds: 300,
  shortWindowSeconds: 20,
  coolingSeconds: 20,
  longCoolingSeconds: 90,
  leverMillis: 1000,
  // Longer than two cases drift apart on their way to the lever, so they collide.
  slowLeverMillis: 15_000,
  sessionHours: 48,
  caseDeadlineSeconds: 1200,
} as const;

export const BUDGET = {
  publicSessionsPerDay: 40,
  sessionsPerAddressPerHour: 8,
  casesPerSession: 3,
  drillsPerSession: 6,
  editsPerSession: 80,
  publicCasesTotal: 150,
  publicDrillsTotal: 200,
  executionPause: 25_000,
  writesPerAddressPerMinute: 60,
} as const;

/** Upper-case ASCII with no ambiguous characters, for printed case numbers. */
export const caseNumber = (requestId: string) =>
  `DI-${requestId.slice(-6).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;
