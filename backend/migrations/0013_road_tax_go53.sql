-- 0013: Telangana road tax as revised by G.O.Ms. No. 53 of 13 Aug 2025 (from 14 Aug 2025).
-- 0003 had the rates from before it (14/17/18%), so every price was too low. The wrong rules
-- are withdrawn, not removed, and the right ones cover the same dates.
--
-- Read from secondary sources that agree with each other and with press reports of the order
-- (13 to 21%, and 15 to 25% for companies and second cars). Check them against the order.

ALTER TABLE tax_rules
  -- Added on the admin page, so it can be taken back there; the original rules can't.
  ADD COLUMN added_by_admin boolean NOT NULL DEFAULT false;

UPDATE tax_rules SET withdrawn_at = now()
 WHERE jurisdiction_level = 'state' AND jurisdiction_code = 'TG' AND component = 'road_tax'
   AND owner_type = 'individual' AND withdrawn_at IS NULL;

INSERT INTO tax_rules
  (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise,
   owner_type, formula, rate_bps, priority, valid_during, source_reference, notes)
SELECT 'state', 'TG', 'road_tax', slab.price_min, slab.price_max, buyer.kind, 'percent',
       CASE WHEN buyer.kind = 'individual' THEN slab.first_bps ELSE slab.other_bps END,
       0, daterange('2026-01-01', NULL),
       'G.O.Ms. No. 53, Transport Dept, 13 Aug 2025 (' || buyer.schedule || ')', slab.label
  FROM (VALUES
         (0::bigint,    50000000::bigint,  1300, 1500, 'Below ₹5 lakh'),
         (50000000,     100000000,         1400, 1600, '₹5 lakh to below ₹10 lakh'),
         (100000000,    200000000,         1800, 2000, '₹10 lakh to below ₹20 lakh'),
         (200000000,    500000000,         2000, 2200, '₹20 lakh to below ₹50 lakh'),
         (500000000,    NULL,              2100, 2500, '₹50 lakh and above')
       ) AS slab (price_min, price_max, first_bps, other_bps, label)
 CROSS JOIN (VALUES
         ('individual'::owner_type, 'Sixth Schedule'),
         ('individual_additional', 'Seventh Schedule'),
         ('company', 'Seventh Schedule')
       ) AS buyer (kind, schedule);
