-- 0012: a person buying a second (or later) car is taxed like a company, so it is its own kind
-- of buyer. A new enum value can't be used in the transaction that adds it: 0013 uses it.
ALTER TYPE owner_type ADD VALUE 'individual_additional';

ALTER TABLE price_checks
  DROP CONSTRAINT price_checks_owner_type_check,
  ADD CONSTRAINT price_checks_owner_type_check
    CHECK (owner_type IN ('individual', 'individual_additional', 'company'));
