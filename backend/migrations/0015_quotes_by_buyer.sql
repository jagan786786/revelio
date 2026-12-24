-- Who a showroom's quote was for. Road tax depends on it, so a showroom can have one quote per
-- kind of buyer for a car at a time. Quotes recorded so far were all collected for a first car.
ALTER TABLE showroom_offers
  ADD COLUMN owner_type owner_type NOT NULL DEFAULT 'individual',
  DROP CONSTRAINT showroom_offers_no_overlap,
  ADD CONSTRAINT showroom_offers_no_overlap
    EXCLUDE USING gist (showroom_id WITH =, variant_id WITH =, owner_type WITH =,
                        valid_during WITH &&)
    WHERE (withdrawn_at IS NULL);
