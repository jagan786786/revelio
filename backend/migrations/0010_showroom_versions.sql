-- 0010: two admins editing one showroom. Every save bumps the version; a save based on an
-- older one is refused instead of silently overwriting the newer edit.
ALTER TABLE showrooms ADD COLUMN version integer NOT NULL DEFAULT 1;

-- The admin home page looks for old quotes among the live, open ones.
CREATE INDEX showroom_offers_open_collected_idx ON showroom_offers (collected_on)
  WHERE withdrawn_at IS NULL AND upper_inf(valid_during);
