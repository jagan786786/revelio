-- What a buyer compares besides the price. One row per car, filled in by staff from the maker's
-- brochure; an empty field is shown as "not known yet", never guessed.
CREATE TABLE car_details (
  variant_id   text PRIMARY KEY REFERENCES variants (id),
  body_type    text CHECK (body_type IN ('hatchback', 'sedan', 'suv', 'muv', 'pickup')),
  seats        smallint CHECK (seats BETWEEN 2 AND 12),
  boot_litres  smallint CHECK (boot_litres BETWEEN 1 AND 3000),
  engine_cc    smallint CHECK (engine_cc BETWEEN 500 AND 9000),
  power_bhp    smallint CHECK (power_bhp BETWEEN 20 AND 2000),
  -- As the maker claims: km per litre, or km per kg for CNG.
  mileage      numeric(4, 1) CHECK (mileage > 0),
  -- Electric cars: km on one charge, as the maker claims.
  range_km     smallint CHECK (range_km BETWEEN 50 AND 2000),
  airbags      smallint CHECK (airbags BETWEEN 0 AND 20),
  -- Where it was read.
  source       text NOT NULL CHECK (source <> ''),
  -- Who filled it in last.
  created_by   text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
