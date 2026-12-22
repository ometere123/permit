-- The filed application and the recorded effect can never be rewritten.
CREATE TRIGGER application_is_immutable
BEFORE UPDATE OF id, session_id, lamp_id, draft_id, draft_revision, reason, form_hash, expected_version, priority, fixtures, created_at ON requests
BEGIN
  SELECT RAISE(ABORT, 'application is immutable');
END;

CREATE TRIGGER effect_is_immutable
BEFORE UPDATE ON effects
BEGIN
  SELECT RAISE(ABORT, 'effect is immutable');
END;

CREATE TRIGGER lamp_never_relights
BEFORE UPDATE OF state ON lamps
WHEN old.state = 'OFF' AND new.state = 'ON'
BEGIN
  SELECT RAISE(ABORT, 'lamps are not relit; open a new session');
END;

CREATE TRIGGER receipt_is_immutable
BEFORE UPDATE ON receipts
BEGIN
  SELECT RAISE(ABORT, 'receipt is immutable');
END;
