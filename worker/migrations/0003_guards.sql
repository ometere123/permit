-- One submission key opens at most one case, however often it arrives.
CREATE TABLE submissions (
  session_id TEXT NOT NULL,
  key        TEXT NOT NULL,
  request_id TEXT NOT NULL,
  PRIMARY KEY (session_id, key)
);

-- The last line of defence: whatever code asks, the database will not darken a
-- lamp for a case that has not cooled off, been graded and been attested.
CREATE TRIGGER lamp_needs_a_finished_case
BEFORE UPDATE OF state ON lamps
WHEN old.state = 'ON' AND new.state = 'OFF'
BEGIN
  SELECT RAISE(ABORT, 'a lamp goes off only for a finished case')
  WHERE NOT EXISTS (
    SELECT 1 FROM requests q
    WHERE q.id = new.last_commit_request AND q.lamp_id = new.id AND q.status = 'COMMITTING'
      AND q.cancelled_at IS NULL AND q.approved_at IS NOT NULL AND q.notice IS NOT NULL
      AND q.cooloff_until IS NOT NULL AND q.cooloff_until <= new.updated_at
      AND (SELECT COUNT(*) FROM attestations t
             WHERE t.request_id = q.id AND t.outcome = 'PASSED' AND t.batch_id IS NOT NULL) = 4);
END;
