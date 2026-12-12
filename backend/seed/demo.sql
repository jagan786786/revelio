-- Demo catalogue for Hyderabad. Fictional prices that mirror the web app's mock data
-- (client/src/services/fairquote/mock-data.ts) so both show the same numbers. Not for production.
-- Safe to run more than once.

INSERT INTO rtos (code, state_code, name, district) VALUES
  ('TG-07', 'TG', 'Ranga Reddy (Kondapur)', 'Ranga Reddy'),
  ('TG-09', 'TG', 'Hyderabad Central (Khairatabad)', 'Hyderabad')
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
