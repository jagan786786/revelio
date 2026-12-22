-- 0005: admin inbox, price-check history, notifications, consent.

-- Enquiries: the buyer's consent to share their contact details with that showroom (DPDP),
-- and when an admin last moved the enquiry on. The inbox lists by status, newest first.
ALTER TABLE enquiries ADD COLUMN consented_at timestamptz;
ALTER TABLE enquiries ADD COLUMN status_changed_at timestamptz;
CREATE INDEX enquiries_status_created_idx ON enquiries (status, created_at DESC);

-- A buyer's price checks, one row per set of inputs (re-checking updates it). The client
-- sends the same inputs again on a retry, so writes are idempotent by the primary key.
CREATE TABLE price_checks (
  user_id          text NOT NULL,
  variant_id       text NOT NULL REFERENCES variants (id),
  pincode          char(6) NOT NULL REFERENCES pincodes (pincode),
  owner_type       text NOT NULL CHECK (owner_type IN ('individual', 'company')),
  payment          text NOT NULL CHECK (payment IN ('cash', 'loan')),
  fair_low_paise   bigint NOT NULL CHECK (fair_low_paise > 0),
  fair_high_paise  bigint NOT NULL CHECK (fair_high_paise >= fair_low_paise),
  checked_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, variant_id, pincode, owner_type, payment)
);
CREATE INDEX price_checks_user_checked_idx ON price_checks (user_id, checked_at DESC);
-- "Who priced this car recently?" when a new showroom quote is recorded.
CREATE INDEX price_checks_variant_checked_idx ON price_checks (variant_id, checked_at DESC);

CREATE TABLE notification_preferences (
  user_id          text PRIMARY KEY,
  price_drops      boolean NOT NULL DEFAULT true,
  enquiry_updates  boolean NOT NULL DEFAULT true,
  weekly_digest    boolean NOT NULL DEFAULT false,
  whatsapp_tips    boolean NOT NULL DEFAULT false,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE notification_kind AS ENUM ('enquiry_update', 'new_quote');

CREATE TABLE notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL,
  kind        notification_kind NOT NULL,
  title       text NOT NULL CHECK (length(title) BETWEEN 1 AND 140),
  body        text NOT NULL CHECK (length(body) <= 500),
  -- In-app paths only, so a notification can never link to another site.
  link        text CHECK (link ~ '^/[A-Za-z0-9/_?=&.-]*$'),
  -- One notification per event per user, however many times the event is replayed.
  dedupe_key  text NOT NULL,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_unread_idx ON notifications (user_id) WHERE read_at IS NULL;
