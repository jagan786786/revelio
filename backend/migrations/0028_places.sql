-- 0028: a pincode is a real place before it is one we have prices for. Until now it could only be there
-- with its RTO, so a buyer anywhere else couldn't even say where they are. The places themselves come
-- from India Post's directory: npm run db:places. docs/design-review.md, section 20.
ALTER TABLE pincodes ADD COLUMN state_code char(2) REFERENCES states (code);
ALTER TABLE pincodes ADD COLUMN district text;
UPDATE pincodes p SET state_code = r.state_code, district = r.district
  FROM rtos r WHERE r.code = p.rto_code;
ALTER TABLE pincodes ALTER COLUMN state_code SET NOT NULL;
ALTER TABLE pincodes ALTER COLUMN district SET NOT NULL;
-- Null: nobody has said yet which RTO registers cars there. The state's own rules still apply.
ALTER TABLE pincodes ALTER COLUMN rto_code DROP NOT NULL;
ALTER TABLE pincodes ADD CONSTRAINT pincodes_rto_in_its_state
  CHECK (rto_code IS NULL OR left(rto_code, 2) = state_code);

-- A pincode that is added with its RTO needs nothing more said about where it is.
CREATE FUNCTION pincode_place_from_rto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.rto_code IS NOT NULL AND (NEW.state_code IS NULL OR NEW.district IS NULL) THEN
    SELECT coalesce(NEW.state_code, r.state_code), coalesce(NEW.district, r.district)
      INTO NEW.state_code, NEW.district FROM rtos r WHERE r.code = NEW.rto_code;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pincodes_place_from_rto BEFORE INSERT ON pincodes
  FOR EACH ROW EXECUTE FUNCTION pincode_place_from_rto();

CREATE INDEX pincodes_state_idx ON pincodes (state_code, district);
