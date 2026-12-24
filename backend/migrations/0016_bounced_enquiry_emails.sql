-- 0016: an enquiry email that came back.
--
-- "Emailed" only means that the provider took it. When the showroom's mail server refuses it later,
-- the provider tells us (POST /v1/webhooks/resend). The enquiry then goes back to the inbox.
-- Set once and kept, so the same enquiry is never emailed to that showroom again.
ALTER TABLE enquiries ADD COLUMN showroom_email_bounced_at timestamptz;
