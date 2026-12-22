-- 0006: soft delete. Rows are never removed: a delete sets deleted_at, and every read
-- ignores rows that have one. Closing an account also blanks the person's details.

ALTER TABLE enquiries ADD COLUMN deleted_at timestamptz;
ALTER TABLE price_checks ADD COLUMN deleted_at timestamptz;
ALTER TABLE notifications ADD COLUMN deleted_at timestamptz;
ALTER TABLE notification_preferences ADD COLUMN deleted_at timestamptz;

-- A closed account's enquiries keep their row but not the buyer's name or number.
-- Live enquiries must still have both.
ALTER TABLE enquiries ALTER COLUMN buyer_name DROP NOT NULL;
ALTER TABLE enquiries ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_contact_unless_deleted
  CHECK (deleted_at IS NOT NULL OR (buyer_name IS NOT NULL AND phone IS NOT NULL));

-- One row per account we know about; deleted_at marks it closed. The API refuses a closed
-- account's sign-in tokens (they stay valid for up to a minute after closing).
CREATE TABLE accounts (
  user_id     text PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

-- Reads only ever look at live rows, so index those.
DROP INDEX enquiries_user_created_idx;
CREATE INDEX enquiries_user_created_idx ON enquiries (user_id, created_at DESC) WHERE deleted_at IS NULL;
DROP INDEX enquiries_status_created_idx;
CREATE INDEX enquiries_status_created_idx ON enquiries (status, created_at DESC) WHERE deleted_at IS NULL;
DROP INDEX price_checks_user_checked_idx;
CREATE INDEX price_checks_user_checked_idx ON price_checks (user_id, checked_at DESC) WHERE deleted_at IS NULL;
DROP INDEX price_checks_variant_checked_idx;
CREATE INDEX price_checks_variant_checked_idx ON price_checks (variant_id, checked_at DESC) WHERE deleted_at IS NULL;
DROP INDEX notifications_user_created_idx;
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC) WHERE deleted_at IS NULL;
DROP INDEX notifications_user_unread_idx;
CREATE INDEX notifications_user_unread_idx ON notifications (user_id) WHERE read_at IS NULL AND deleted_at IS NULL;
