-- 0018: who gets a buyer's number, and when a stored event is late.
--
-- A showroom gets enquiries by email only at an address it has confirmed: we email a code there,
-- the showroom reads it out on the phone, and staff enter it. It counts for that address only, so
-- changing the showroom's email starts again, also when it is later changed back.
ALTER TABLE showrooms ADD COLUMN email_version integer NOT NULL DEFAULT 1;

-- In the database, so that no way of changing the address can forget it.
CREATE FUNCTION count_showroom_email_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.email_version := OLD.email_version + 1;
  RETURN NEW;
END $$;
CREATE TRIGGER showroom_email_changed BEFORE UPDATE ON showrooms
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION count_showroom_email_change();

CREATE TABLE showroom_email_checks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  showroom_id   text NOT NULL REFERENCES showrooms (id),
  email         text NOT NULL,
  -- showrooms.email_version when the code was sent.
  email_version integer NOT NULL,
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
