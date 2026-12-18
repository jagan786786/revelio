-- Showrooms, what each one quotes for a car, and buyers contacting them.
--
-- The same car costs different amounts at different showrooms, and a showroom's quote
-- changes over time. So an offer is: one showroom × one variant × a date range, with its
-- own charge lines and its own benefits. Ranges for the same showroom and variant can't
-- overlap, exactly like ex-showroom prices.

-- Coordinates for "showrooms within N km of my pincode". Nullable: a pincode we price for
-- but haven't located yet still works for everything else.
ALTER TABLE pincodes
  ADD COLUMN latitude  numeric(8, 5) CHECK (latitude BETWEEN 6 AND 38),    -- India's extent
  ADD COLUMN longitude numeric(8, 5) CHECK (longitude BETWEEN 68 AND 98);

CREATE TABLE showrooms (
  id             text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  brand_id       bigint NOT NULL REFERENCES brands (id),
  name           text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
  address        text NOT NULL CHECK (length(address) BETWEEN 5 AND 300),
  area           text NOT NULL,
  pincode        char(6) NOT NULL REFERENCES pincodes (pincode),
  latitude       numeric(8, 5) NOT NULL CHECK (latitude BETWEEN 6 AND 38),
  longitude      numeric(8, 5) NOT NULL CHECK (longitude BETWEEN 68 AND 98),
  -- E.164 Indian numbers only, so contact links can be built without guessing.
  phone          text NOT NULL CHECK (phone ~ '^\+91[0-9]{10}$'),
  whatsapp       text CHECK (whatsapp ~ '^\+91[6-9][0-9]{9}$'),
  email          text CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  website        text CHECK (website ~ '^https://'),
  opening_hours  text,
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX showrooms_brand_active_idx ON showrooms (brand_id) WHERE is_active;

CREATE TYPE offer_source AS ENUM (
  'dealer_quote',   -- a written quote from the showroom
  'mystery_shop',   -- we asked as a buyer
  'buyer_report'    -- a buyer told us, with their quote
);

CREATE TABLE showroom_offers (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  showroom_id   text NOT NULL REFERENCES showrooms (id),
  variant_id    text NOT NULL REFERENCES variants (id),
  valid_during  daterange NOT NULL CHECK (NOT isempty(valid_during)),
  waiting_days  integer CHECK (waiting_days BETWEEN 0 AND 730),
  source        offer_source NOT NULL,
  collected_on  date NOT NULL,
  notes         text CHECK (length(notes) <= 1000),
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  EXCLUDE USING gist (showroom_id WITH =, variant_id WITH =, valid_during WITH &&)
);
CREATE INDEX showroom_offers_variant_idx ON showroom_offers USING gist (variant_id, valid_during);

-- What the showroom charges, line by line, with the same codes the quote audit uses.
CREATE TABLE showroom_offer_charges (
  offer_id     bigint NOT NULL REFERENCES showroom_offers (id) ON DELETE CASCADE,
  code         text NOT NULL CHECK (code IN (
                 'ex_showroom', 'road_tax', 'road_safety_cess', 'registration', 'hsrp',
                 'smart_card', 'tcs', 'hypothecation', 'insurance',
                 'accessories', 'handling', 'extended_warranty')),
  amount_paise bigint NOT NULL CHECK (amount_paise BETWEEN 0 AND 1000000000000),
  PRIMARY KEY (offer_id, code)
);

CREATE TYPE benefit_kind AS ENUM (
  'cash_discount',       -- money off the price
  'exchange_bonus',      -- extra for trading in an old car
  'corporate_discount',  -- for employees of listed companies
  'accessories',         -- free accessories
  'extended_warranty',   -- free extended warranty
  'free_service',        -- free paid services / maintenance
  'insurance_addon',     -- add-ons included in the insurance
  'other'
);

-- What the showroom gives. value_paise is what the buyer would pay for it elsewhere, so a
-- pricier showroom that includes more can still be the better deal.
CREATE TABLE showroom_offer_benefits (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id     bigint NOT NULL REFERENCES showroom_offers (id) ON DELETE CASCADE,
  kind         benefit_kind NOT NULL,
  description  text NOT NULL CHECK (length(description) BETWEEN 2 AND 200),
  value_paise  bigint NOT NULL CHECK (value_paise BETWEEN 0 AND 100000000000),
  conditions   text CHECK (length(conditions) <= 300)
);
CREATE INDEX showroom_offer_benefits_offer_idx ON showroom_offer_benefits (offer_id);

CREATE TYPE contact_channel AS ENUM ('call', 'whatsapp', 'email');
CREATE TYPE enquiry_status AS ENUM ('new', 'sent', 'closed');

-- A signed-in buyer asking a showroom to get in touch. Holds personal data (name, phone):
-- only the buyer who sent it can read it back through the API.
CREATE TABLE enquiries (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            text NOT NULL,
  -- The client's Idempotency-Key: a retried or double-clicked send makes one enquiry.
  idempotency_key    text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  showroom_id        text NOT NULL REFERENCES showrooms (id),
  variant_id         text NOT NULL REFERENCES variants (id),
  offer_id           bigint REFERENCES showroom_offers (id),
  buyer_name         text NOT NULL CHECK (length(buyer_name) BETWEEN 2 AND 80),
  phone              text NOT NULL CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  preferred_contact  contact_channel NOT NULL,
  message            text CHECK (length(message) <= 1000),
  status             enquiry_status NOT NULL DEFAULT 'new',
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX enquiries_user_created_idx ON enquiries (user_id, created_at DESC);
