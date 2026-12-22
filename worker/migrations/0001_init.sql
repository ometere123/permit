-- PERMIT authoritative state. Every transition that matters is a conditional
-- write, so two workers can never both win.

CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,
  token_hash   TEXT NOT NULL,
  lamp_id      TEXT NOT NULL UNIQUE,
  draft_id     TEXT NOT NULL UNIQUE,
  operator     INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);

CREATE TABLE lamps (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL,
  state               TEXT NOT NULL CHECK (state IN ('ON','OFF')),
  version             INTEGER NOT NULL,
  last_commit_request TEXT,
  updated_at          INTEGER NOT NULL
);

CREATE TABLE drafts (
  id               TEXT PRIMARY KEY,
  session_id       TEXT NOT NULL,
  revision         INTEGER NOT NULL DEFAULT 0,
  reason           TEXT NOT NULL DEFAULT '',
  preview_revision INTEGER NOT NULL DEFAULT 0,
  preview_text     TEXT,
  preview_run_id   TEXT,
  edits            INTEGER NOT NULL DEFAULT 0,
  previews         INTEGER NOT NULL DEFAULT 0,
  updated_at       INTEGER NOT NULL
);

CREATE TABLE requests (
  id                TEXT PRIMARY KEY,
  session_id        TEXT NOT NULL,
  lamp_id           TEXT NOT NULL,
  draft_id          TEXT NOT NULL,
  draft_revision    INTEGER NOT NULL,
  reason            TEXT NOT NULL,
  form_hash         TEXT NOT NULL,
  expected_version  INTEGER NOT NULL,
  priority          TEXT NOT NULL,
  fixtures          TEXT NOT NULL,
  preview_status    TEXT NOT NULL,
  preview_run_id    TEXT,
  status            TEXT NOT NULL,
  status_reason     TEXT,
  approval_nonce    TEXT,
  approval_deadline INTEGER,
  approved_at       INTEGER,
  cancelled_at      INTEGER,
  cooloff_until     INTEGER,
  notice            TEXT,
  feedback          INTEGER,
  deadline          INTEGER NOT NULL,
  exhibit_title     TEXT,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  completed_at      INTEGER
);
CREATE INDEX requests_by_session ON requests (session_id, created_at);

CREATE TABLE stamps (
  request_id TEXT NOT NULL,
  stamp      TEXT NOT NULL,
  run_id     TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (request_id, stamp)
);

CREATE TABLE faults (
  request_id TEXT NOT NULL,
  fault      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (request_id, fault)
);

CREATE TABLE attestations (
  request_id     TEXT NOT NULL,
  dept           TEXT NOT NULL,
  attestation_id TEXT NOT NULL UNIQUE,
  event_id       TEXT NOT NULL,
  run_id         TEXT NOT NULL,
  outcome        TEXT NOT NULL,
  evidence       TEXT NOT NULL,
  batch_id       TEXT,
  created_at     INTEGER NOT NULL,
  PRIMARY KEY (request_id, dept)
);

CREATE TABLE batches (
  id          TEXT PRIMARY KEY,
  event_count INTEGER NOT NULL,
  new_rows    INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE ledger (
  attestation_id TEXT PRIMARY KEY,
  request_id     TEXT NOT NULL,
  batch_id       TEXT NOT NULL,
  created_at     INTEGER NOT NULL
);
CREATE INDEX ledger_by_request ON ledger (request_id);

CREATE TABLE journal (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id  TEXT NOT NULL,
  run_id      TEXT NOT NULL,
  function_id TEXT NOT NULL,
  step_id     TEXT NOT NULL,
  attempt     INTEGER NOT NULL,
  status      TEXT NOT NULL,
  event_id    TEXT,
  detail      TEXT,
  observed_at INTEGER NOT NULL,
  UNIQUE (run_id, step_id, attempt, status)
);
CREATE INDEX journal_by_request ON journal (request_id, seq);

CREATE TABLE effects (
  idempotency_key TEXT PRIMARY KEY,
  request_id      TEXT NOT NULL UNIQUE,
  lamp_id         TEXT NOT NULL,
  before_version  INTEGER NOT NULL,
  after_version   INTEGER NOT NULL,
  resulting_state TEXT NOT NULL CHECK (resulting_state = 'OFF'),
  committed_at    INTEGER NOT NULL,
  run_id          TEXT NOT NULL,
  UNIQUE (lamp_id, before_version)
);

CREATE TABLE native_runs (
  run_id      TEXT PRIMARY KEY,
  request_id  TEXT NOT NULL,
  body        TEXT NOT NULL,
  captured_at INTEGER NOT NULL
);
CREATE INDEX native_runs_by_request ON native_runs (request_id);

CREATE TABLE receipts (
  request_id TEXT PRIMARY KEY,
  body       TEXT NOT NULL,
  digest     TEXT NOT NULL,
  signature  TEXT NOT NULL,
  key_id     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE drills (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  kind       TEXT NOT NULL,
  detail     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX drills_by_session ON drills (session_id, created_at);

CREATE TABLE drill_marks (
  drill_id    TEXT NOT NULL,
  label       TEXT NOT NULL,
  run_id      TEXT NOT NULL,
  function_id TEXT NOT NULL,
  detail      TEXT NOT NULL,
  sent_at     INTEGER NOT NULL,
  started_at  INTEGER NOT NULL,
  PRIMARY KEY (drill_id, label, run_id)
);

CREATE TABLE counters (
  key        TEXT PRIMARY KEY,
  value      INTEGER NOT NULL,
  expires_at INTEGER
);

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
