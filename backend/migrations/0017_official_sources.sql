-- 0017: official sources for the rules that cited newspapers and websites, and a realistic
-- insurance range. Read on 24 December 2026.
--
-- No tax or fee changes here: only what each rule cites, and only on the rules that 0003 made.
-- One that was added, replaced or checked on the admin page keeps what the admin wrote. Nothing is marked as checked: a person still compares each one with its source
-- (Tax and insurance, "Check").
UPDATE tax_rules r
   SET source_reference = official.reference, issuing_authority = official.authority,
       notes = coalesce(official.notes, r.notes)
  FROM (VALUES
    ('Telangana EV policy waiver, as reported by Spinny (Apr 2026)', NULL,
     'G.O.Ms. No. 41, Transport, Roads and Buildings Dept, 16 Nov 2024',
     'Government of Telangana, Transport, Roads and Buildings Department',
     'Ends on 31 December 2026. On 23 December 2026 the minister said an extension was being considered; change the end date only once an order is issued.'),
    ('Telangana Motor Vehicles Taxation (Amendment) Act, 2026; reported by The South First', 'road_safety_cess',
     'Telangana Act No. 8 of 2026, section 3-C and Ninth Schedule',
     'Government of Telangana',
     'The Act names no exemption for electric cars. In force from 1 March 2026 according to press reports; the commencement notification has not been seen.'),
    ('Central Motor Vehicles Rules fee for a new LMV (indicative)', 'registration',
     'Central Motor Vehicles Rules, 1989, rule 81, item 4(d): transport.telangana.gov.in/html/fees-registration.html',
     'Government of Telangana, Transport Department', NULL),
    ('RC smart card fee (indicative)', 'smart_card',
     'Central Motor Vehicles Rules, 1989, rule 81, item 4, note 1: transport.telangana.gov.in/html/fees-registration.html',
     'Government of Telangana, Transport Department', NULL),
    ('Hypothecation endorsement on the RC (indicative)', 'hypothecation',
     'Central Motor Vehicles Rules, 1989, rule 81, item 9(b): transport.telangana.gov.in/html/fees-registration.html',
     'Government of Telangana, Transport Department', NULL),
    ('Income-tax Act, section 206C(1F)', 'tcs',
     'Income-tax Act, 2025, section 394(1), table no. 6 (until 31 March 2026: Income-tax Act, 1961, section 206C(1F))',
     'Government of India, Income Tax Department', NULL)
  ) AS official (old_source, component, reference, authority, notes)
 WHERE r.source_reference = official.old_source
   AND (official.component IS NULL OR r.component::text = official.component)
   AND r.jurisdiction_code IN ('TG', 'IN')
   -- 0003's own rows: not one added or replaced on the admin page, whatever it cites.
   AND NOT r.added_by_admin AND r.replaces_id IS NULL
   AND r.withdrawn_at IS NULL AND r.reviewed_at IS NULL AND r.issuing_authority IS NULL;

-- The number plate has no official price for new cars that we could find.
UPDATE tax_rules
   SET notes = 'Not confirmed. A 2025 state order for older cars was reported at ₹590 to ₹700; other published estimates go up to ₹1,100. Compare with a real invoice.'
 WHERE component = 'hsrp' AND jurisdiction_code = 'TG' AND withdrawn_at IS NULL
   AND NOT added_by_admin AND replaces_id IS NULL AND issuing_authority IS NULL
   AND reviewed_at IS NULL AND source_reference = 'High-security number plate, Telangana (indicative)';

-- Insurance: 0003's 2.49% to 2.89% was made up for the demo, and lower than every published figure,
-- so honest quotes looked too expensive. Published first-year estimates for the Creta, Nexon and
-- Nexon EV in Hyderabad (December 2026) run from 3.58% to 5.40% of the ex-showroom price. These are
-- websites' estimates, not insurers' quotes: replace them on the admin page once there are some.
UPDATE insurance_bands SET withdrawn_at = now()
 WHERE state_code = 'TG' AND withdrawn_at IS NULL AND low_bps = 249 AND high_bps = 289
   AND valid_during = daterange('2026-01-01', NULL)
   AND source = 'FairQuote sample of comprehensive + zero-dep premiums, Hyderabad (demo)';
INSERT INTO insurance_bands (state_code, low_bps, high_bps, valid_during, source)
SELECT 'TG', 350, 550, daterange('2026-01-01', NULL),
       'Published estimates for Hyderabad, December 2026 (ZigWheels, Autocar India, Cars24, 91Wheels), rounded outwards'
 WHERE NOT EXISTS (
   SELECT 1 FROM insurance_bands WHERE state_code = 'TG' AND withdrawn_at IS NULL
 );
