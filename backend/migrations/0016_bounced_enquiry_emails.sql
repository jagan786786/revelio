-- 0016: an enquiry email that came back.
--
-- "Emailed" only means that the provider took it. When the showroom's mail server refuses it later,
-- the provider tells us (POST /v1/webhooks/resend). The enquiry then goes back to the inbox.
-- Also set when the provider refuses the address at once. Set once, together with the note for
-- the team, so a repeat adds no second note, and the enquiry isn't emailed again.
ALTER TABLE enquiries
  ADD COLUMN showroom_email_bounced_at timestamptz,
  -- The team was given it, because it couldn't be emailed when it came in. It stays theirs: someone
  -- may be on the phone about it when emailing becomes possible.
  ADD COLUMN left_to_team_at timestamptz;
