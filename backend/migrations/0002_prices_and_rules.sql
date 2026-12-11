-- Prices and the rules that turn them into an on-road price.
--
-- Everything here is versioned by date (daterange, end exclusive) instead of being
-- overwritten: a proforma dated in March must be checked against March's price and March's
-- tax rules, not today's. Exclusion constraints make overlapping versions impossible, so the
-- database itself guarantees "exactly one price on any given day".

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE owner_type AS ENUM ('individual', 'company');
CREATE TYPE payment_mode AS ENUM ('cash', 'loan');

-- Manufacturer ex-showroom price. GST is already included.
CREATE TABLE ex_showroom_prices (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id    text NOT NULL REFERENCES variants (id),
  state_code    char(2) NOT NULL REFERENCES states (code),
  amount_paise  bigint NOT NULL CHECK (amount_paise > 0),
  valid_during  daterange NOT NULL CHECK (NOT isempty(valid_during) AND NOT lower_inf(valid_during)),
  source        text NOT NULL,
  source_url    text,
  created_by    text NOT NULL,  -- Clerk user id, or 'seed'
  created_at    timestamptz NOT NULL DEFAULT now(),
  EXCLUDE USING gist (variant_id WITH =, state_code WITH =, valid_during WITH &&)
);

CREATE TYPE jurisdiction_level AS ENUM ('country', 'state', 'rto');
CREATE TYPE charge_component AS ENUM (
  'road_tax',
  'road_safety_cess',
  'registration',
  'hsrp',
  'smart_card',
  'tcs',
  'hypothecation'
);
CREATE TYPE rule_formula AS ENUM ('percent', 'fixed');

-- A statutory charge rule. The engine picks, per component, the matching rule from the
-- most specific jurisdiction (rto > state > country), then the highest priority. NULL in a
-- condition column means "any".
CREATE TABLE tax_rules (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  jurisdiction_level  jurisdiction_level NOT NULL,
  jurisdiction_code   text NOT NULL,  -- 'IN', 'TG' or 'TG-07'
  component           charge_component NOT NULL,

  -- Conditions. Price band is on ex-showroom: min inclusive, max exclusive.
  price_min_paise     bigint NOT NULL DEFAULT 0 CHECK (price_min_paise >= 0),
  price_max_paise     bigint CHECK (price_max_paise IS NULL OR price_max_paise > price_min_paise),
  fuels               fuel_type[] CHECK (fuels IS NULL OR cardinality(fuels) > 0),
  owner_type          owner_type,
  payment_mode        payment_mode,

  -- What to charge: a percentage of ex-showroom, or a fixed amount.
  formula             rule_formula NOT NULL,
  rate_bps            integer CHECK (rate_bps BETWEEN 0 AND 10000),
  amount_paise        bigint CHECK (amount_paise >= 0),

  priority            integer NOT NULL DEFAULT 0,
  valid_during        daterange NOT NULL CHECK (NOT isempty(valid_during) AND NOT lower_inf(valid_during)),
  source_reference    text NOT NULL,  -- gazette, notification or the secondary source used
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),

  CHECK (
    (formula = 'percent' AND rate_bps IS NOT NULL AND amount_paise IS NULL)
    OR (formula = 'fixed' AND amount_paise IS NOT NULL AND rate_bps IS NULL)
  ),
  CHECK (
    (jurisdiction_level = 'country' AND jurisdiction_code ~ '^[A-Z]{2}$')
    OR (jurisdiction_level = 'state' AND jurisdiction_code ~ '^[A-Z]{2}$')
    OR (jurisdiction_level = 'rto' AND jurisdiction_code ~ '^[A-Z]{2}-[0-9]{2,3}$')
  )
);
CREATE INDEX tax_rules_lookup_idx ON tax_rules (jurisdiction_code, component);
CREATE INDEX tax_rules_valid_during_idx ON tax_rules USING gist (valid_during);

-- Market insurance range (comprehensive with zero-dep) as a share of ex-showroom. A range,
-- not a rule: insurance is the one charge the buyer can legitimately shop around for.
CREATE TABLE insurance_bands (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  state_code    char(2) NOT NULL REFERENCES states (code),
  low_bps       integer NOT NULL CHECK (low_bps BETWEEN 0 AND 10000),
  high_bps      integer NOT NULL CHECK (high_bps BETWEEN 0 AND 10000),
  valid_during  daterange NOT NULL CHECK (NOT isempty(valid_during) AND NOT lower_inf(valid_during)),
  source        text NOT NULL,
  CHECK (high_bps >= low_bps),
  EXCLUDE USING gist (state_code WITH =, valid_during WITH &&)
);
