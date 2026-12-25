-- 0021: what a buyer keeps: dealers' quotes, reports of a wrong price, and a shortlist.

-- A dealer's quote the buyer saved, and every version of it. A version is never changed: an edit,
-- or a check against newer prices, adds one. Private: it never becomes a showroom offer.
CREATE TABLE saved_quotes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          text NOT NULL,
  idempotency_key  text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  name             text CHECK (length(name) BETWEEN 1 AND 80),  -- null once the account is closed
  variant_id       text NOT NULL REFERENCES variants (id),
  current_version  integer NOT NULL DEFAULT 1 CHECK (current_version > 0),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  UNIQUE (user_id, idempotency_key),
  UNIQUE (id, user_id)
);
CREATE INDEX saved_quotes_mine_idx ON saved_quotes (user_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE saved_quote_versions (
  quote_id        uuid NOT NULL,
  version         integer NOT NULL CHECK (version > 0),
  user_id         text NOT NULL,
  -- What it was made from; a retry must be the same.
  input_hash      text NOT NULL,
  pincode         char(6) NOT NULL REFERENCES pincodes (pincode),
  owner_type      owner_type NOT NULL,
  payment_mode    text NOT NULL CHECK (payment_mode IN ('cash', 'loan')),
  dealer_name     text CHECK (length(dealer_name) BETWEEN 1 AND 120),
  showroom_id     text REFERENCES showrooms (id),
  quoted_on       date NOT NULL,
  expires_on      date CHECK (expires_on >= quoted_on),
  lines           jsonb NOT NULL,      -- [{code, amountPaise}]: a charge that isn't here wasn't on the quote
  discounts       jsonb NOT NULL,      -- [{kind, amountPaise, applies}]
  payable_paise   bigint NOT NULL CHECK (payable_paise >= 0),
  complete        boolean NOT NULL,    -- every charge the buyer has to pay is on it
  audit           jsonb NOT NULL,      -- the audit as the buyer saw it: fair price, rules, verdicts
  created_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz,
  PRIMARY KEY (quote_id, version),
  FOREIGN KEY (quote_id, user_id) REFERENCES saved_quotes (id, user_id)
);
CREATE INDEX saved_quote_versions_user_idx ON saved_quote_versions (user_id);

CREATE FUNCTION keep_saved_quote_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.input_hash, NEW.pincode, NEW.owner_type, NEW.payment_mode, NEW.quoted_on, NEW.expires_on,
      NEW.lines, NEW.discounts, NEW.payable_paise, NEW.complete, NEW.audit, NEW.created_at)
     IS DISTINCT FROM
     (OLD.input_hash, OLD.pincode, OLD.owner_type, OLD.payment_mode, OLD.quoted_on, OLD.expires_on,
      OLD.lines, OLD.discounts, OLD.payable_paise, OLD.complete, OLD.audit, OLD.created_at) THEN
    RAISE EXCEPTION 'a saved quote version is never changed: add a new one';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER saved_quote_versions_fixed BEFORE UPDATE ON saved_quote_versions
  FOR EACH ROW EXECUTE FUNCTION keep_saved_quote_version();

-- A buyer says that an amount we show is wrong.
CREATE TYPE price_report_status AS ENUM ('received', 'in_review', 'corrected', 'not_changed');
CREATE TABLE price_reports (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference         text NOT NULL UNIQUE CHECK (reference ~ '^R-[A-Z0-9]{8}$'),
  user_id           text NOT NULL,
  idempotency_key   text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  variant_id        text NOT NULL REFERENCES variants (id),
  pincode           char(6) NOT NULL REFERENCES pincodes (pincode),
  owner_type        owner_type NOT NULL,
  payment_mode      text NOT NULL CHECK (payment_mode IN ('cash', 'loan')),
  -- The showroom quote it is about, and its state then; null = our fair price.
  offer_id          bigint REFERENCES showroom_offers (id),
  offer_version     integer,
  saved_quote_id    uuid,
  saved_version     integer,
  charge_code       text NOT NULL CHECK (charge_code ~ '^[a-z_]{2,40}$'),  -- or 'total'
  shown_paise       bigint NOT NULL CHECK (shown_paise BETWEEN 0 AND 1000000000000),
  expected_paise    bigint CHECK (expected_paise BETWEEN 0 AND 1000000000000),
  message           text CHECK (length(message) <= 1000),
  status            price_report_status NOT NULL DEFAULT 'received',
  version           integer NOT NULL DEFAULT 1,
  -- For the buyer. Never says who reported it or what evidence we hold.
  answer            text CHECK (length(answer) BETWEEN 3 AND 500),
  handled_by        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  status_changed_at timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  UNIQUE (user_id, idempotency_key),
  CHECK ((offer_id IS NULL) = (offer_version IS NULL)),
  CHECK ((saved_quote_id IS NULL) = (saved_version IS NULL)),
  CHECK (status IN ('received', 'in_review') OR answer IS NOT NULL),
  -- About one thing: whoever answers must know which.
  CHECK (offer_id IS NULL OR saved_quote_id IS NULL),
  FOREIGN KEY (saved_quote_id, saved_version) REFERENCES saved_quote_versions (quote_id, version)
);
CREATE INDEX price_reports_mine_idx ON price_reports (user_id, created_at DESC, id DESC);
CREATE INDEX price_reports_open_idx ON price_reports (created_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX price_reports_handled_by_idx ON price_reports (handled_by);

-- When each showroom was open to buyers: with it, a quote's past can be told (visible-offer.ts).
CREATE TABLE showroom_activity (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  showroom_id  text NOT NULL REFERENCES showrooms (id),
  active       boolean NOT NULL,
  since        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX showroom_activity_showroom_idx ON showroom_activity (showroom_id, id);
-- What is closed now may have been open before. That isn't on record, so it counts as closed.
INSERT INTO showroom_activity (showroom_id, active, since)
SELECT id, is_active, created_at FROM showrooms;
CREATE FUNCTION record_showroom_activity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO showroom_activity (showroom_id, active) VALUES (NEW.id, NEW.is_active);
  RETURN NULL;
END $$;
CREATE TRIGGER showrooms_activity_added AFTER INSERT ON showrooms
  FOR EACH ROW EXECUTE FUNCTION record_showroom_activity();
CREATE TRIGGER showrooms_activity_changed AFTER UPDATE OF is_active ON showrooms
  FOR EACH ROW WHEN (OLD.is_active IS DISTINCT FROM NEW.is_active)
  EXECUTE FUNCTION record_showroom_activity();

CREATE INDEX showroom_offers_replaces_idx ON showroom_offers (replaces_id);

-- A car the buyer is thinking about, at a place. One row however often it is tapped.
CREATE TABLE wishlist_items (
  id                  uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,  -- for paging
  user_id             text NOT NULL,
  variant_id          text NOT NULL REFERENCES variants (id),
  pincode             char(6) NOT NULL REFERENCES pincodes (pincode),
  owner_type          owner_type NOT NULL,
  payment_mode        text NOT NULL CHECK (payment_mode IN ('cash', 'loan')),
  price_alerts        boolean NOT NULL DEFAULT false,
  -- Goes up when alerts are turned on or off, or the purchase changes: an alert that was stored for
  -- an earlier subscription is not for this one.
  subscription        integer NOT NULL DEFAULT 1,
  -- The last look: the lowest complete price, whose it was, and every offer there was. An alert is
  -- for one that wasn't there yet. seen_offer_ids null = never looked.
  lowest_paise        bigint CHECK (lowest_paise > 0),
  lowest_offer_id     bigint,
  seen_offer_ids      bigint[],
  checked_at          timestamptz,
  -- Up by one with every change, so that a price looked up before one is never written over it.
  version             integer NOT NULL DEFAULT 1,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  PRIMARY KEY (user_id, variant_id, pincode),
  CHECK ((lowest_paise IS NULL) = (lowest_offer_id IS NULL))
);
CREATE INDEX wishlist_items_mine_idx ON wishlist_items (user_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX wishlist_items_page_idx ON wishlist_items (variant_id, pincode, user_id)
  WHERE deleted_at IS NULL;
CREATE INDEX wishlist_items_alerts_idx ON wishlist_items (variant_id, pincode, user_id)
  WHERE price_alerts AND deleted_at IS NULL;

ALTER TYPE notification_kind ADD VALUE 'price_report';
ALTER TYPE notification_kind ADD VALUE 'lower_price';
