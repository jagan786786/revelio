-- 0013: Telangana road tax as revised by G.O.Ms. No. 53 of 13 Aug 2025 (from 14 Aug 2025).
-- 0003 had the rates from before it (14/17/18%), so every price was too low. The wrong rules
-- are withdrawn, not removed, and the right ones cover the same dates.
--
-- The order: https://www.transport.telangana.gov.in/pdf_uploads/2025TRB_MS53.PDF
--   Sixth Schedule            a person's first car:  13, 14, 18, 20, 21 %
--   Seventh Schedule          a company's car:       15, 16, 20, 22, 25 %
--   Seventh Schedule, col. 8  a second or later car: the Sixth Schedule's rate plus 2 points
-- Its slabs are "below" 50 lakh and "above" 50 lakh. A car at exactly 50 lakh is in neither; it
-- is priced as above. Ask the Transport Department if that ever matters.

ALTER TABLE tax_rules
  -- Added on the admin page, so it can be taken back there; the original rules can't.
  ADD COLUMN added_by_admin boolean NOT NULL DEFAULT false;

-- Only 0003's own three rules may be replaced here. If someone has already changed them on the
-- admin page, stop: which rate is right is theirs to say, not this file's.
DO $$
DECLARE
  expected int;
  others   int;
BEGIN
  SELECT count(*) FILTER (WHERE original), count(*) FILTER (WHERE NOT original)
    INTO expected, others
    FROM (SELECT replaces_id IS NULL AND valid_during = daterange('2026-01-01', NULL)
                 AND source_reference = 'Spinny, "Road Tax in Telangana", updated 24 Apr 2026'
                 AS original
            FROM tax_rules
           WHERE jurisdiction_level = 'state' AND jurisdiction_code = 'TG'
             AND component = 'road_tax' AND owner_type = 'individual' AND withdrawn_at IS NULL
         ) live;
  IF expected <> 3 OR others <> 0 THEN
    RAISE EXCEPTION 'Telangana road tax was changed on the admin page. Undo those changes on Tax and insurance, run the migrations again, then enter any newer rates there.';
  END IF;
END $$;

UPDATE tax_rules SET withdrawn_at = now()
 WHERE jurisdiction_level = 'state' AND jurisdiction_code = 'TG' AND component = 'road_tax'
   AND owner_type = 'individual' AND withdrawn_at IS NULL;

INSERT INTO tax_rules
  (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise,
   owner_type, formula, rate_bps, priority, valid_during, source_reference, notes)
SELECT 'state', 'TG', 'road_tax', slab.price_min, slab.price_max, buyer.kind, 'percent',
       CASE buyer.kind
         WHEN 'individual' THEN slab.first_bps
         WHEN 'individual_additional' THEN slab.first_bps + 200
         ELSE slab.company_bps
       END,
       0, daterange('2026-01-01', NULL),
       'G.O.Ms. No. 53, Transport Dept, 13 Aug 2025 (' || buyer.schedule || ')', slab.label
  FROM (VALUES
         (0::bigint,    50000000::bigint,  1300, 1500, 'Below ₹5 lakh'),
         (50000000,     100000000,         1400, 1600, '₹5 lakh to below ₹10 lakh'),
         (100000000,    200000000,         1800, 2000, '₹10 lakh to below ₹20 lakh'),
         (200000000,    500000000,         2000, 2200, '₹20 lakh to below ₹50 lakh'),
         (500000000,    NULL,              2100, 2500, '₹50 lakh and above')
       ) AS slab (price_min, price_max, first_bps, company_bps, label)
 CROSS JOIN (VALUES
         ('individual'::owner_type, 'Sixth Schedule'),
         ('individual_additional', 'Seventh Schedule, column 8'),
         ('company', 'Seventh Schedule')
       ) AS buyer (kind, schedule);
