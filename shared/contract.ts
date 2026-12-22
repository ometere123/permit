import type { CaseStatus, Department, DrillKind, Fixture, Priority } from "./domain";
import type { NoticeVariant, NoticeVerdict } from "./notice";
import type { JournalEntry, PrimitiveProof } from "./primitives";

/** Who is asking. The store checks the token against the session on every call. */
export type Actor = { sessionId: string; token: string };

/** What the ledger holds and whether it can take another case. Public figures only. */
export type HealthView = {
  publicSessionsToday: number;
  publicCases: number;
  publicDrills: number;
  lastUsage: { executions: number; limit: number; at: number } | null;
  admitting: boolean;
  /** Which allowance is spent, when one is. */
  closed: "day" | "month" | null;
  /** The general allowance has gone and only the reserve for first-time visitors is left. */
  onReserve: boolean;
  allowance: { spentToday: number; perDay: number; monthlyCutoff: number; reopensAt: number };
};

export type LampView = { id: string; state: "ON" | "OFF"; version: number };

export type DraftView = {
  id: string;
  revision: number;
  reason: string;
  previewRevision: number;
  previewText: string | null;
  previewRunId: string | null;
  edits: number;
  previews: number;
};

export type CaseSummary = {
  id: string;
  status: CaseStatus;
  priority: Priority;
  fixtures: Fixture[];
  createdAt: number;
};

export type DeskView = {
  sessionId: string;
  expiresAt: number;
  lamp: LampView;
  draft: DraftView;
  cases: CaseSummary[];
  casesLeft: number;
  drillsLeft: number;
};

export type AttestationView = {
  dept: Department;
  outcome: "PASSED" | "FAILED";
  evidence: string;
  runId: string;
  createdAt: number;
  batchId: string | null;
};

export type BatchView = { id: string; eventCount: number; newRows: number; createdAt: number };

export type EffectView = {
  requestId: string;
  lampId: string;
  beforeVersion: number;
  afterVersion: number;
  resultingState: "OFF";
  committedAt: number;
  runId: string;
};

export type NoticeView = {
  variant: NoticeVariant;
  text: string;
  verdict: NoticeVerdict;
  runId: string;
  experimentRef: { experimentName: string; variant: string } | null;
  writer: "deterministic-template";
};

export type NativeRun = {
  runId: string;
  functionId: string;
  status: string;
  queuedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  spans: Array<{ name: string; type: string; status: string; startedAt: string | null; endedAt: string | null }>;
  capturedAt: number;
};

export type CaseView = {
  id: string;
  caseNumber: string;
  sessionId: string;
  status: CaseStatus;
  statusReason: string | null;
  reason: string;
  priority: Priority;
  fixtures: Fixture[];
  previewStatus: "previewed" | "skipped";
  formHash: string;
  draftId: string;
  draftRevision: number;
  expectedVersion: number;
  lamp: LampView;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
  approval: { deadline: number | null; approvedAt: number | null; nonce: string | null };
  cooloffUntil: number | null;
  cancelledAt: number | null;
  departments: AttestationView[];
  batches: BatchView[];
  notice: NoticeView | null;
  effect: EffectView | null;
  journal: JournalEntry[];
  nativeRuns: NativeRun[];
  primitives: PrimitiveProof[];
  receiptSealed: boolean;
  feedback: boolean | null;
  /** Set only on the committed copy served when the ledger cannot answer. */
  savedAt?: number;
};

export type DrillMark = {
  label: string;
  runId: string;
  functionId: string;
  detail: Record<string, unknown>;
  sentAt: number;
  startedAt: number;
};

export type DrillView = {
  id: string;
  kind: DrillKind;
  createdAt: number;
  detail: Record<string, unknown>;
  marks: DrillMark[];
  batches: BatchView[];
  edits: number;
  previews: number;
};

export type SignedReceipt = {
  receipt: Record<string, unknown>;
  digest: string;
  signature: string;
  algorithm: "Ed25519";
  keyId: string;
};

export type Exhibit = {
  id: string;
  title: string;
  status: CaseStatus;
  createdAt: number;
  observed: number;
  savedAt?: number;
};

export type Verdict =
  | { committed: true; effect: EffectView }
  | { committed: false; status: CaseStatus; reason: string };

export type ValidatedCase = {
  requestId: string;
  lampId: string;
  priority: Priority;
  fixtures: Fixture[];
  formHash: string;
};

export type StoreOps = {
  createSession: [{ addressKey: string; operatorKey?: string }, { sessionId: string; token: string; lampId: string; expiresAt: number }];
  desk: [{ actor: Actor }, DeskView];
  editDraft: [{ actor: Actor; revision: number; reason: string; addressKey: string }, DraftView & { announce: boolean }];
  createCase: [{ actor: Actor; revision: number; priority: Priority; fixtures: Fixture[]; addressKey: string; operatorKey?: string; key?: string }, { requestId: string; lampId: string; formHash: string; priority: Priority; repeated: boolean }];
  caseView: [{ actor: Actor; requestId: string }, CaseView];
  approve: [{ actor: Actor; requestId: string; nonce: string; addressKey: string }, { approved: true; nonceHash: string; repeated: boolean }];
  cancel: [{ actor: Actor; requestId: string; addressKey: string }, { cancelled: boolean; status: CaseStatus; repeated: boolean }];
  feedback: [{ actor: Actor; requestId: string; liked: boolean }, { runId: string; experimentRef: { experimentName: string; variant: string } | null }];
  createDrill: [{ actor: Actor; kind: DrillKind; addressKey: string; detail: Record<string, unknown> }, { drillId: string }];
  drills: [{ actor: Actor }, DrillView[]];
  dispatchFailed: [{ requestId: string; message: string }, null];

  validate: [{ requestId: string; runId: string }, { ok: true; case: ValidatedCase } | { ok: false; reason: string; status: CaseStatus }];
  journal: [{ requestId: string; runId: string; functionId: string; stepId: string; attempt: number; status: "ok" | "failed"; eventId?: string | null; detail?: Record<string, unknown> | null }, null];
  setStatus: [{ requestId: string; status: CaseStatus; reason?: string }, { status: CaseStatus }];
  stamp: [{ requestId: string; stamp: string; runId: string }, { inserted: boolean; total: number }];
  consumeFault: [{ requestId: string; fault: Fixture }, { fire: boolean }];
  openApproval: [{ requestId: string; windowSeconds: number }, { nonceHash: string; deadline: number; status: CaseStatus }];
  approvalState: [{ requestId: string }, { state: "approved" | "pending" | "closed"; status: CaseStatus; deadline: number | null }];
  convene: [{ requestId: string }, { status: CaseStatus }];
  departmentBrief: [{ requestId: string; dept: Department }, { active: boolean; fixtures: Fixture[]; reason: string; formHash: string; recomputedHash: string; lampState: "ON" | "OFF"; lampVersion: number; expectedVersion: number; approvedAt: number | null }];
  attest: [{ requestId: string; dept: Department; attestationId: string; eventId: string; runId: string; outcome: "PASSED" | "FAILED"; evidence: string }, { inserted: boolean }];
  reconcileBatch: [{ batchId: string; entries: Array<{ attestationId: string; requestId: string }> }, BatchView];
  tally: [{ requestId: string }, { complete: boolean; missing: Department[]; unreconciled: Department[]; failed: Department[]; status: CaseStatus }];
  cooldown: [{ requestId: string }, { until: number; status: CaseStatus }];
  /** The ledger grades the text itself; the caller cannot supply a score. */
  recordNotice: [{ requestId: string; notice: Omit<NoticeView, "verdict"> }, NoticeVerdict];
  commit: [{ requestId: string; runId: string }, Verdict];
  writePreview: [{ draftId: string; revision: number; text: string; runId: string }, null];
  drillMark: [{ drillId: string; label: string; runId: string; functionId: string; sentAt: number; detail: Record<string, unknown> }, null];
  /** `spans` counts the step traces already filed for the run. */
  runIndex: [{ requestId: string }, Array<{ runId: string; functionId: string; spans: number }>];
  fileNativeRuns: [{ requestId: string; runs: NativeRun[] }, null];
  sealReceipt: [{ requestId: string }, { sealed: boolean; digest: string | null }];

  receipt: [{ actor?: Actor; requestId: string }, SignedReceipt];
  receiptKey: [Record<string, never>, { keyId: string; publicKey: JsonWebKey }];
  exhibits: [Record<string, never>, Exhibit[]];
  exhibit: [{ requestId: string }, CaseView];
  publish: [{ operatorKey: string; requestId: string; title: string }, null];
  health: [{ usage?: { executions: number; limit: number } }, HealthView];
};

export type StoreOp = keyof StoreOps;
export type StoreArgs<K extends StoreOp> = StoreOps[K][0];
export type StoreResult<K extends StoreOp> = StoreOps[K][1];

export type StoreErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "invalid"
  | "conflict"
  | "rate_limited"
  | "budget_exhausted";

export const STORE_ERROR_STATUS: Record<StoreErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  invalid: 400,
  conflict: 409,
  rate_limited: 429,
  budget_exhausted: 429,
};
