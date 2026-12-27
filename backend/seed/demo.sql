-- Demo catalogue for Hyderabad. Fictional prices that mirror the web app's mock data
-- (client/src/services/fairquote/mock-data.ts) so both show the same numbers. Not for production.
-- Safe to run more than once.

INSERT INTO rtos (code, state_code, name, district, city) VALUES
  ('TG-07', 'TG', 'Ranga Reddy (Kondapur)', 'Ranga Reddy', 'Hyderabad'),
  ('TG-09', 'TG', 'Hyderabad Central (Khairatabad)', 'Hyderabad', 'Hyderabad')
ON CONFLICT (code) DO NOTHING;

INSERT INTO pincodes (pincode, rto_code, locality) VALUES
  ('500084', 'TG-07', 'Kondapur'),
  ('500032', 'TG-07', 'Gachibowli'),
  ('500081', 'TG-07', 'Madhapur'),
  ('500004', 'TG-09', 'Khairatabad')
ON CONFLICT (pincode) DO NOTHING;

INSERT INTO brands (name) VALUES ('Mahindra'), ('Hyundai'), ('Tata')
ON CONFLICT (name) DO NOTHING;

INSERT INTO models (brand_id, name)
SELECT b.id, m.model
FROM (VALUES ('Mahindra', 'Thar'), ('Hyundai', 'Creta'), ('Tata', 'Nexon'), ('Tata', 'Nexon EV'))
  AS m (brand, model)
JOIN brands b ON b.name = m.brand
ON CONFLICT (brand_id, name) DO NOTHING;

INSERT INTO variants (id, model_id, name, fuel, transmission)
SELECT v.id, mo.id, v.name, v.fuel::fuel_type, v.transmission::transmission_type
FROM (VALUES
  ('thar-lx-4wd-at', 'Thar', 'LX 4WD AT', 'diesel', 'automatic'),
  ('creta-sx-o', 'Creta', 'SX(O)', 'petrol', 'manual'),
  ('nexon-creative-plus', 'Nexon', 'Creative+', 'petrol', 'manual'),
  ('nexon-ev-creative-45', 'Nexon EV', 'Creative 45', 'electric', 'automatic')
) AS v (id, model, name, fuel, transmission)
JOIN models mo ON mo.name = v.model
ON CONFLICT (id) DO NOTHING;

INSERT INTO ex_showroom_prices
  (variant_id, state_code, amount_paise, valid_during, source, created_by)
SELECT p.variant_id, 'TG', p.amount_paise, daterange('2026-01-01', NULL), 'Demo price list', 'seed'
FROM (VALUES
  ('thar-lx-4wd-at', 152500000),
  ('creta-sx-o', 161800000),
  ('nexon-creative-plus', 112000000),
  ('nexon-ev-creative-45', 139900000)
) AS p (variant_id, amount_paise)
WHERE NOT EXISTS (
  SELECT 1 FROM ex_showroom_prices e WHERE e.variant_id = p.variant_id AND e.state_code = 'TG'
);

-- Showrooms around west Hyderabad, and what each quotes for the Thar (demo data).
-- Offer dates are relative to today, so the demo always has current quotes. Re-running is
-- safe: an offer is only added for a showroom and car that have none yet.
INSERT INTO pincodes (pincode, rto_code, locality) VALUES
  ('500049', 'TG-07', 'Miyapur'),
  ('500072', 'TG-07', 'Kukatpally')
ON CONFLICT (pincode) DO NOTHING;

UPDATE pincodes p SET latitude = c.lat, longitude = c.lng
FROM (VALUES
  ('500084', 17.46450, 78.36400), ('500032', 17.44010, 78.34890), ('500081', 17.44830, 78.39150),
  ('500004', 17.40880, 78.46050), ('500049', 17.49680, 78.36140), ('500072', 17.48490, 78.41380)
) AS c (pincode, lat, lng)
WHERE p.pincode = c.pincode AND p.latitude IS NULL;

INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone, whatsapp, email, opening_hours)
SELECT s.id, b.id, s.name, s.address, s.area, s.pincode, s.lat, s.lng, s.phone, s.whatsapp, s.email, s.hours
FROM brands b, (VALUES
  ('sri-venkateshwara', 'Sri Venkateshwara Motors', 'Sri Venkateshwara Motors, Kondapur, Hyderabad 500084', 'Kondapur', '500084', 17.46450, 78.36400, '+914023456701', '+919849012301', 'sales@srivenkateshwara.example', 'Mon–Sat 9:30–19:30, Sun 10:00–14:00'),
  ('deccan-auto', 'Deccan Auto', 'Deccan Auto, Gachibowli, Hyderabad 500032', 'Gachibowli', '500032', 17.44010, 78.34890, '+914023456702', '+919849012302', 'enquiry@deccanauto.example', 'Daily 9:00–20:00'),
  ('metro-motors', 'Metro Motors', 'Metro Motors, Miyapur, Hyderabad 500049', 'Miyapur', '500049', 17.49680, 78.36140, '+914023456703', NULL, 'hello@metromotors.example', 'Mon–Sat 10:00–19:00'),
  ('kukatpally-auto', 'Kukatpally Auto Hub', 'Kukatpally Auto Hub, Kukatpally, Hyderabad 500072', 'Kukatpally', '500072', 17.48490, 78.41380, '+914023456704', '+919849012304', NULL, 'Daily 9:30–19:30'),
  ('city-motors', 'City Motors', 'City Motors, Madhapur, Hyderabad 500081', 'Madhapur', '500081', 17.44830, 78.39150, '+914023456705', '+919849012305', 'sales@citymotors.example', 'Mon–Sat 9:30–19:00'),
  ('lakshmi-motors', 'Lakshmi Motors', 'Lakshmi Motors, Hafeezpet, Hyderabad 500049', 'Hafeezpet', '500049', 17.48400, 78.35660, '+914023456706', '+919849012306', NULL, 'Mon–Sun 9:00–20:00')
) AS s (id, name, address, area, pincode, lat, lng, phone, whatsapp, email, hours)
WHERE b.name = 'Mahindra'
ON CONFLICT (id) DO NOTHING;

-- sri-venkateshwara
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'sri-venkateshwara', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 18, CURRENT_DATE - 4), 21, 'mystery_shop', CURRENT_DATE - 18, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'sri-venkateshwara' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'sri-venkateshwara' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 18, CURRENT_DATE - 4));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 4600000)) AS c (code, amount)
WHERE o.showroom_id = 'sri-venkateshwara' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 18
ON CONFLICT (offer_id, code) DO NOTHING;
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'sri-venkateshwara', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 4, NULL), 21, 'mystery_shop', CURRENT_DATE - 4, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'sri-venkateshwara' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'sri-venkateshwara' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 4, NULL));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 4250000)) AS c (code, amount)
WHERE o.showroom_id = 'sri-venkateshwara' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 4
ON CONFLICT (offer_id, code) DO NOTHING;

-- deccan-auto
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'deccan-auto', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 20, CURRENT_DATE - 6), 14, 'dealer_quote', CURRENT_DATE - 20, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 20, CURRENT_DATE - 6));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 5200000), ('accessories', 1800000), ('handling', 500000)) AS c (code, amount)
WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 20
ON CONFLICT (offer_id, code) DO NOTHING;
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'deccan-auto', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 6, NULL), 14, 'dealer_quote', CURRENT_DATE - 6, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 6, NULL));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 5130000), ('accessories', 1800000)) AS c (code, amount)
WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 6
ON CONFLICT (offer_id, code) DO NOTHING;
INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
SELECT o.id, 'accessories', 'Accessory pack (mats, mud flaps, body cover)', 800000, NULL FROM showroom_offers o
WHERE o.showroom_id = 'deccan-auto' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 6
  AND NOT EXISTS (SELECT 1 FROM showroom_offer_benefits x WHERE x.offer_id = o.id AND x.description = 'Accessory pack (mats, mud flaps, body cover)');

-- metro-motors
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'metro-motors', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 40, NULL), 45, 'buyer_report', CURRENT_DATE - 40, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'metro-motors' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'metro-motors' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 40, NULL));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 4100000)) AS c (code, amount)
WHERE o.showroom_id = 'metro-motors' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 40
ON CONFLICT (offer_id, code) DO NOTHING;
INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
SELECT o.id, 'extended_warranty', '3-year extended warranty', 1800000, NULL FROM showroom_offers o
WHERE o.showroom_id = 'metro-motors' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 40
  AND NOT EXISTS (SELECT 1 FROM showroom_offer_benefits x WHERE x.offer_id = o.id AND x.description = '3-year extended warranty');
INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
SELECT o.id, 'free_service', 'First 2 paid services free', 600000, NULL FROM showroom_offers o
WHERE o.showroom_id = 'metro-motors' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 40
  AND NOT EXISTS (SELECT 1 FROM showroom_offer_benefits x WHERE x.offer_id = o.id AND x.description = 'First 2 paid services free');

-- kukatpally-auto
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'kukatpally-auto', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 3, NULL), 30, 'dealer_quote', CURRENT_DATE - 3, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'kukatpally-auto' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'kukatpally-auto' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 3, NULL));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 4520000)) AS c (code, amount)
WHERE o.showroom_id = 'kukatpally-auto' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 3
ON CONFLICT (offer_id, code) DO NOTHING;
INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
SELECT o.id, 'cash_discount', 'Year-end cash discount', 1500000, NULL FROM showroom_offers o
WHERE o.showroom_id = 'kukatpally-auto' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 3
  AND NOT EXISTS (SELECT 1 FROM showroom_offer_benefits x WHERE x.offer_id = o.id AND x.description = 'Year-end cash discount');
INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
SELECT o.id, 'corporate_discount', 'Corporate discount', 500000, 'Employees of listed companies, with ID card' FROM showroom_offers o
WHERE o.showroom_id = 'kukatpally-auto' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 3
  AND NOT EXISTS (SELECT 1 FROM showroom_offer_benefits x WHERE x.offer_id = o.id AND x.description = 'Corporate discount');

-- city-motors
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'city-motors', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 35, NULL), 20, 'mystery_shop', CURRENT_DATE - 35, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'city-motors' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'city-motors' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 35, NULL));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 4370000), ('accessories', 1200000), ('handling', 500000)) AS c (code, amount)
WHERE o.showroom_id = 'city-motors' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 35
ON CONFLICT (offer_id, code) DO NOTHING;

-- lakshmi-motors
INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, created_by)
SELECT 'lakshmi-motors', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 2, NULL), 10, 'dealer_quote', CURRENT_DATE - 2, 'seed'
WHERE NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'lakshmi-motors' AND o.variant_id = 'thar-lx-4wd-at' AND o.created_by <> 'seed')
  AND NOT EXISTS (SELECT 1 FROM showroom_offers o WHERE o.showroom_id = 'lakshmi-motors' AND o.variant_id = 'thar-lx-4wd-at' AND o.valid_during && daterange(CURRENT_DATE - 2, NULL));
INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
SELECT o.id, c.code, c.amount FROM showroom_offers o, (VALUES ('ex_showroom', 152500000), ('road_tax', 27450000), ('road_safety_cess', 500000), ('registration', 60000), ('hsrp', 110000), ('smart_card', 20000), ('tcs', 1525000), ('insurance', 3990000), ('handling', 1000000)) AS c (code, amount)
WHERE o.showroom_id = 'lakshmi-motors' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 2
ON CONFLICT (offer_id, code) DO NOTHING;
INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
SELECT o.id, 'exchange_bonus', 'Exchange bonus', 2000000, 'When you trade in a car registered in your name' FROM showroom_offers o
WHERE o.showroom_id = 'lakshmi-motors' AND o.variant_id = 'thar-lx-4wd-at' AND lower(o.valid_during) = CURRENT_DATE - 2
  AND NOT EXISTS (SELECT 1 FROM showroom_offer_benefits x WHERE x.offer_id = o.id AND x.description = 'Exchange bonus');


-- Buyers see reviewed quotes only, so the demo's are approved. (Real quotes are approved on the
-- Showroom quotes page, by someone who has looked at the proforma.)
WITH seeded AS (
  UPDATE showroom_offers SET review = 'approved', version = version + 1
   WHERE created_by = 'seed' AND review IS NULL AND version = 1
  RETURNING id
)
INSERT INTO offer_reviews (offer_id, reviewed_version, decision, reviewer_id, evidence_ref, reason)
SELECT id, 1, 'approved', 'seed', 'demo data: no proforma exists', 'Fictional quote for the demo'
  FROM seeded;
