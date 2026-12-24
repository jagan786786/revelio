-- 0018: who gets a buyer's number, and when a stored event is late.
--
-- A showroom gets enquiries by email only at an address it has confirmed: we email a code there,
-- the showroom reads it out on the phone, and staff enter it. It counts for that address only, so
-- changing the showroom's email starts again.
CREATE TABLE showroom_email_checks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  showroom_id   text NOT NULL REFERENCES showrooms (id),
  email         text NOT NULL,
  code_hash     text NOT NULL,
  tries         integer NOT NULL DEFAULT 0,
  created_by    text NOT NULL,  -- a Clerk user id, or 'erased'
  created_at    timestamptz NOT NULL DEFAULT now(),
  confirmed_at  timestamptz
);
CREATE INDEX showroom_email_checks_showroom_idx ON showroom_email_checks (showroom_id, id);
CREATE INDEX showroom_email_checks_created_by_idx ON showroom_email_checks (created_by);

-- 0014 gave events that were already waiting for a later day today's date as their due date, so
-- they would be reported as late until that day.
UPDATE outbox_events SET due_at = next_attempt_at
 WHERE delivered_at IS NULL AND attempts = 0 AND next_attempt_at > due_at;
