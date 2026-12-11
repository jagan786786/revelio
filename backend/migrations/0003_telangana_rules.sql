-- Reference data: national and Telangana statutory charges for new private cars.
--
-- Lives in a migration (not the demo seed) because the calculator is wrong without it, and
-- because every rate change should go through code review with its source attached.
--
-- ⚠ Road tax slabs come from a secondary source and are simplified (they don't separate
-- company-owned cars, so only individual owners are covered; company quotes are refused
-- until a rule exists). Confirm against the Telangana Transport Department notification
-- before relying on them.

INSERT INTO states (code, name) VALUES ('TG', 'Telangana');

-- Rule validity starts on the date we verified it, not when the law started: we don't claim
-- to know the rate on dates we never checked.
INSERT INTO tax_rules
  (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise,
   fuels, owner_type, payment_mode, formula, rate_bps, amount_paise, priority,
   valid_during, source_reference, notes)
VALUES
  -- Lifetime road tax on ex-showroom, by price slab.
  ('state', 'TG', 'road_tax', 0, 100000000, NULL, 'individual', NULL, 'percent', 1400, NULL, 0,
   daterange('2026-01-01', NULL), 'Spinny, "Road Tax in Telangana", updated 24 Apr 2026',
   'Below ₹10 lakh'),
  ('state', 'TG', 'road_tax', 100000000, 200000000, NULL, 'individual', NULL, 'percent', 1700, NULL, 0,
   daterange('2026-01-01', NULL), 'Spinny, "Road Tax in Telangana", updated 24 Apr 2026',
   '₹10 lakh to ₹20 lakh'),
  ('state', 'TG', 'road_tax', 200000000, NULL, NULL, 'individual', NULL, 'percent', 1800, NULL, 0,
   daterange('2026-01-01', NULL), 'Spinny, "Road Tax in Telangana", updated 24 Apr 2026',
   '₹20 lakh and above'),

  -- EV policy: road tax and registration fee waived for EVs registered up to 31 Dec 2026.
  -- Higher priority than the slabs, and it expires by itself on 1 Jan 2027.
  ('state', 'TG', 'road_tax', 0, NULL, '{electric}', NULL, NULL, 'percent', 0, NULL, 10,
   daterange('2026-01-01', '2027-01-01'), 'Telangana EV policy waiver, as reported by Spinny (Apr 2026)',
   'EV road tax waiver'),
  ('state', 'TG', 'registration', 0, NULL, '{electric}', NULL, NULL, 'fixed', NULL, 0, 10,
   daterange('2026-01-01', '2027-01-01'), 'Telangana EV policy waiver, as reported by Spinny (Apr 2026)',
   'EV registration fee waiver'),

  -- One-time road safety cess on new cars at first registration.
  ('state', 'TG', 'road_safety_cess', 0, NULL, NULL, NULL, NULL, 'fixed', NULL, 500000, 0,
   daterange('2026-03-01', NULL),
   'Telangana Motor Vehicles Taxation (Amendment) Act, 2026; reported by The South First', NULL),

  -- Registration paperwork. Indicative amounts: confirm with the RTO fee schedule.
  ('state', 'TG', 'registration', 0, NULL, NULL, NULL, NULL, 'fixed', NULL, 60000, 0,
   daterange('2026-01-01', NULL), 'Central Motor Vehicles Rules fee for a new LMV (indicative)', NULL),
  ('state', 'TG', 'hsrp', 0, NULL, NULL, NULL, NULL, 'fixed', NULL, 110000, 0,
   daterange('2026-01-01', NULL), 'High-security number plate, Telangana (indicative)', NULL),
  ('state', 'TG', 'smart_card', 0, NULL, NULL, NULL, NULL, 'fixed', NULL, 20000, 0,
   daterange('2026-01-01', NULL), 'RC smart card fee (indicative)', NULL),
  ('state', 'TG', 'hypothecation', 0, NULL, NULL, NULL, 'loan', 'fixed', NULL, 150000, 0,
   daterange('2026-01-01', NULL), 'Hypothecation endorsement on the RC (indicative)',
   'Only when the car is bought on a loan'),

  -- National: TCS at 1% when the sale value exceeds ₹10 lakh (strictly above, hence +1 paisa).
  ('country', 'IN', 'tcs', 100000001, NULL, NULL, NULL, NULL, 'percent', 100, NULL, 0,
   daterange('2026-01-01', NULL), 'Income-tax Act, section 206C(1F)', 'Claimable against income tax');

INSERT INTO insurance_bands (state_code, low_bps, high_bps, valid_during, source)
VALUES ('TG', 249, 289, daterange('2026-01-01', NULL),
        'FairQuote sample of comprehensive + zero-dep premiums, Hyderabad (demo)');
