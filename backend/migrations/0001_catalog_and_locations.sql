-- Locations and the car catalogue.
--
-- A buyer gives us a pincode. Taxes are decided by the RTO that registers the car and the
-- state it belongs to, so pincode → RTO → state is the chain every price lookup walks.

CREATE TABLE states (
  code  char(2) PRIMARY KEY CHECK (code ~ '^[A-Z]{2}$'),  -- vehicle-registration code: TG, KA
  name  text NOT NULL UNIQUE
);

CREATE TABLE rtos (
  code        text PRIMARY KEY CHECK (code ~ '^[A-Z]{2}-[0-9]{2,3}$'),  -- TG-07
  state_code  char(2) NOT NULL REFERENCES states (code),
  name        text NOT NULL,
  district    text NOT NULL
);
CREATE INDEX rtos_state_code_idx ON rtos (state_code);

CREATE TABLE pincodes (
  pincode   char(6) PRIMARY KEY CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  rto_code  text NOT NULL REFERENCES rtos (code),
  locality  text NOT NULL
);
CREATE INDEX pincodes_rto_code_idx ON pincodes (rto_code);

CREATE TABLE brands (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE
);

CREATE TABLE models (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  brand_id  bigint NOT NULL REFERENCES brands (id),
  name      text NOT NULL,
  UNIQUE (brand_id, name)
);

CREATE TYPE fuel_type AS ENUM ('petrol', 'diesel', 'cng', 'electric', 'hybrid');
CREATE TYPE transmission_type AS ENUM ('manual', 'automatic');

CREATE TABLE variants (
  id            text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),  -- URL-safe slug
  model_id      bigint NOT NULL REFERENCES models (id),
  name          text NOT NULL,
  fuel          fuel_type NOT NULL,
  transmission  transmission_type NOT NULL,
  is_active     boolean NOT NULL DEFAULT true,
  UNIQUE (model_id, name, fuel, transmission)
);
CREATE INDEX variants_model_id_idx ON variants (model_id);
