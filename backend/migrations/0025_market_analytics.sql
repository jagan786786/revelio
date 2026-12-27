-- 0025: market figures: what showrooms quoted, month by month, and (kept apart) what buyers paid.
--
-- An observation is one version of a reviewed quote or purchase, as counted. Months are worked out
-- from observations, never typed, and can be rebuilt at any time. Nothing here names a buyer.

-- The city buyers think of: Greater Hyderabad is several districts. Null = the district itself.
ALTER TABLE rtos ADD COLUMN city text CHECK (length(city) BETWEEN 2 AND 80);
UPDATE rtos SET city = 'Hyderabad'
 WHERE code IN ('TG-07', 'TG-08', 'TG-09', 'TG-10', 'TG-11', 'TG-12', 'TG-13', 'TG-14');

-- What the insurance on a quote covers: {cover, years, addOns}. Null = the quote doesn't say, and
-- then its premium can't be compared with another.
ALTER TABLE showroom_offers ADD COLUMN insurance_details jsonb
  CHECK (insurance_details IS NULL
         OR (jsonb_typeof(insurance_details) = 'object'
             AND insurance_details ?& ARRAY['cover', 'years', 'addOns']));

-- What a buyer paid in the end, given with their consent, and counted once a reviewer has compared it
-- with the invoice.
CREATE TYPE purchase_report_status AS ENUM ('received', 'approved', 'rejected');
CREATE TABLE purchase_reports (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          text NOT NULL,
  idempotency_key  text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  input_hash       text NOT NULL,
  -- The quote they accepted: one they saved, or a private offer they chose.
  saved_quote_id   uuid,
  saved_version    integer,
  request_id       uuid REFERENCES quote_requests (id),
  showroom_id      text NOT NULL REFERENCES showrooms (id),
  variant_id       text NOT NULL REFERENCES variants (id),
  pincode          char(6) NOT NULL REFERENCES pincodes (pincode),
  owner_type       owner_type NOT NULL,
  payment_mode     payment_mode NOT NULL,
  lines            jsonb NOT NULL,   -- [{code, amountPaise}]
  discounts        jsonb NOT NULL,   -- [{kind, amountPaise}]
  -- Every charge less the cash discount: exchange and corporate money isn't for everyone.
  paid_paise       bigint NOT NULL CHECK (paid_paise > 0),
  bought_on        date NOT NULL,
  booked_on        date,
  delivered_on     date,
  evidence_ref     text CHECK (length(evidence_ref) BETWEEN 3 AND 500),  -- null once withdrawn
  -- What the reviewer read on the invoice: letters and digits only. Null once withdrawn.
  invoice_key      text CHECK (invoice_key ~ '^[A-Z0-9]{1,40}$'),
  -- The reviewer saw that the quote was this showroom's too. A saved quote is what the buyer typed.
  quote_confirmed  boolean NOT NULL DEFAULT false,
  consented_at     timestamptz NOT NULL DEFAULT now(),
  status           purchase_report_status NOT NULL DEFAULT 'received',
  reason           text CHECK (length(reason) BETWEEN 3 AND 300),        -- the buyer reads it
  reviewed_by      text,
  reviewed_at      timestamptz,
  version          integer NOT NULL DEFAULT 1 CHECK (version > 0),
  withdrawn_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  UNIQUE (user_id, idempotency_key),
  FOREIGN KEY (saved_quote_id, saved_version) REFERENCES saved_quote_versions (quote_id, version),
  CHECK ((saved_quote_id IS NULL) = (saved_version IS NULL)),
  CHECK (num_nonnulls(saved_quote_id, request_id) = 1),
  CHECK (delivered_on >= booked_on),
  CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
  CHECK ((status = 'received') = (reviewed_at IS NULL)),
  CHECK (status <> 'rejected' OR reason IS NOT NULL),
  CHECK (evidence_ref IS NOT NULL OR withdrawn_at IS NOT NULL OR deleted_at IS NOT NULL),
  CHECK (status <> 'approved' OR invoice_key IS NOT NULL OR withdrawn_at IS NOT NULL
         OR deleted_at IS NOT NULL)
);
-- One purchase counts once. After it was turned down or taken back, it can be sent again.
CREATE UNIQUE INDEX purchase_reports_saved_once_idx ON purchase_reports (saved_quote_id)
  WHERE status <> 'rejected' AND withdrawn_at IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX purchase_reports_request_once_idx ON purchase_reports (request_id)
  WHERE status <> 'rejected' AND withdrawn_at IS NULL AND deleted_at IS NULL;
-- One invoice counts once, whichever quotes it was told from. Numbers start again each April.
CREATE UNIQUE INDEX purchase_reports_invoice_once_idx ON purchase_reports
  (showroom_id, invoice_key, (extract(year FROM bought_on - interval '3 months')))
  WHERE status = 'approved' AND withdrawn_at IS NULL AND deleted_at IS NULL;
CREATE INDEX purchase_reports_mine_idx ON purchase_reports (user_id, created_at DESC, id DESC);
CREATE INDEX purchase_reports_staff_idx ON purchase_reports (created_at DESC, id DESC)
  WHERE deleted_at IS NULL AND withdrawn_at IS NULL;
CREATE INDEX purchase_reports_reviewed_by_idx ON purchase_reports (reviewed_by);

CREATE TABLE market_observations (
  source_type          text NOT NULL CHECK (source_type IN ('showroom_offer', 'purchase_report')),
  source_id            text NOT NULL,
  source_version       integer NOT NULL CHECK (source_version > 0),
  is_current           boolean NOT NULL DEFAULT true,
  quality              text NOT NULL CHECK (quality IN (
                         'eligible', 'unreviewed', 'rejected', 'withdrawn', 'incomplete', 'unpriced',
                         'excluded')),
  -- Where the showroom was when this was first recorded: one that moves leaves its past behind.
  rto_code             text NOT NULL REFERENCES rtos (code),
  city                 text NOT NULL,        -- 'TG-Hyderabad', that RTO's; follows a new name
  -- Whose showroom it was. Null = nobody we know; once known it stays, also after a transfer.
  dealer_id            uuid REFERENCES dealers (id),
  -- They had it on that day. If not, it says nothing about them; it only isn't independent of them.
  dealer_certain       boolean NOT NULL DEFAULT false,
  showroom_id          text NOT NULL REFERENCES showrooms (id),
  variant_id           text NOT NULL REFERENCES variants (id),
  owner_type           owner_type NOT NULL,
  payment_mode         payment_mode NOT NULL,
  observed_on          date NOT NULL,        -- the day in India
  -- Null once a buyer takes their contribution back.
  payable_paise        bigint CHECK (payable_paise >= 0),
  cash_discount_paise  bigint CHECK (cash_discount_paise >= 0),  -- null = the quote doesn't say
  benefits             jsonb NOT NULL DEFAULT '[]',              -- [{kind, valuePaise, conditional}]
  waiting_days         integer CHECK (waiting_days >= 0),
  delivery_days        integer CHECK (delivery_days >= 0),
  insurance_paise      bigint CHECK (insurance_paise >= 0),
  insurance_package    text,                 -- null = the quote doesn't say what is covered
  quoted_paise         bigint,               -- purchases: the quote they had accepted
  quote_match          text CHECK (quote_match IN ('matched', 'changed_package', 'later_quote',
                                                  'unconfirmed_quote')),
  recorded_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_type, source_id, source_version),
  CHECK (quality <> 'eligible' OR payable_paise IS NOT NULL),
  CHECK (dealer_id IS NOT NULL OR NOT dealer_certain)
);
CREATE UNIQUE INDEX market_observations_current_idx
  ON market_observations (source_type, source_id) WHERE is_current;
CREATE INDEX market_observations_compare_idx
  ON market_observations (city, variant_id, observed_on) WHERE is_current AND quality = 'eligible';
CREATE INDEX market_observations_ownerless_idx
  ON market_observations (showroom_id) WHERE dealer_id IS NULL;
CREATE INDEX market_observations_place_idx ON market_observations (rto_code);

-- Every event is handled once, however often it is delivered.
CREATE TABLE market_event_receipts (
  event_id     uuid PRIMARY KEY,
  source_type  text NOT NULL,
  source_id    text NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now()
);

-- One figure. Counts are exact here; what is shown, and from how many showrooms, is decided when it
-- is read (features/price-intelligence/engine/coverage.ts).
CREATE TABLE market_monthly (
  metric          text NOT NULL CHECK (metric IN (
                    'payable', 'discount', 'waiting_days', 'paid', 'delivery_days')),
  city            text NOT NULL,
  variant_id      text NOT NULL REFERENCES variants (id),
  owner_type      text NOT NULL,   -- 'any' where it makes no difference
  payment_mode    text NOT NULL,
  month           date NOT NULL CHECK (extract(day FROM month) = 1),
  median_value    bigint,          -- paise or days; null = nothing counts (any more)
  sample_size     integer NOT NULL CHECK (sample_size >= 0),
  dealer_count    integer NOT NULL CHECK (dealer_count >= 0),
  policy_version  integer NOT NULL,
  refreshed_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (metric, city, variant_id, owner_type, payment_mode, month),
  CHECK ((median_value IS NULL) = (sample_size = 0)),
  CHECK (dealer_count <= sample_size)
);

-- Prices far from the others, for a person to look at. A flag changes nothing by itself.
CREATE TABLE market_reviews (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type     text NOT NULL,
  source_id       text NOT NULL,
  -- Null, with the deviation it could be worked out from, once a buyer takes their purchase back.
  value_paise     bigint,
  baseline_paise  bigint NOT NULL CHECK (baseline_paise > 0),
  baseline_count  integer NOT NULL CHECK (baseline_count > 0),
  deviation_bps   integer,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'kept', 'excluded')),
  reason          text CHECK (length(reason) BETWEEN 3 AND 300),
  decided_by      text,
  decided_at      timestamptz,
  version         integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id),   -- the amounts of a source never change: a correction is a new one
  CHECK ((status = 'open') = (decided_by IS NULL)),
  CHECK ((status = 'open') = (reason IS NULL)),
  CHECK ((value_paise IS NULL) = (deviation_bps IS NULL))
);
CREATE INDEX market_reviews_list_idx ON market_reviews (created_at DESC, id DESC);
CREATE INDEX market_reviews_decided_by_idx ON market_reviews (decided_by);

-- The daily comparison of the figures with their sources.
CREATE TABLE market_reconciliations (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at   timestamptz NOT NULL DEFAULT now(),
  seen_at      timestamptz NOT NULL DEFAULT now(),   -- it says so while it runs
  finished_at  timestamptz,
  missed       integer NOT NULL DEFAULT 0,   -- sources whose event never arrived
  drifted      integer NOT NULL DEFAULT 0    -- months that were different after a rebuild
);
