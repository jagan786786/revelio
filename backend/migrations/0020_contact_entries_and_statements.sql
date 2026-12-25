-- 0020: who entered a showroom's contact, and how a WhatsApp number was checked.
--
-- Who typed an email address or number, one row per change of it (showrooms.*_version). It used to
-- be read from the activity log; for showrooms saved before the log had it, everybody who ever saved
-- one counted, which could leave nobody to confirm it. A contact with no row here (all of today's
-- unconfirmed ones, or one changed by an older API) isn't confirmed until somebody saves the
-- showroom, and so answers for it. Confirmed email addresses stay confirmed.
CREATE TABLE showroom_contact_entries (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  showroom_id     text NOT NULL REFERENCES showrooms (id),
  channel         text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  contact_version integer NOT NULL,
  created_by      text NOT NULL,  -- a Clerk user id, or 'erased'
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (showroom_id, channel, contact_version)
);
CREATE INDEX showroom_contact_entries_created_by_idx ON showroom_contact_entries (created_by);

-- We can't send a WhatsApp message ourselves: the admin saw the code of 0019 before the showroom
-- did, so it proved nothing. Now the admin states how they checked the number, and that is what is
-- kept. Numbers confirmed by a code alone no longer count (see confirmed-contact.ts).
ALTER TABLE showroom_whatsapp_checks
  ADD COLUMN confirmed_how text,
  ALTER COLUMN code_hash DROP NOT NULL,
  ADD CONSTRAINT showroom_whatsapp_checks_code_or_how
    CHECK (code_hash IS NOT NULL OR confirmed_how IS NOT NULL);
