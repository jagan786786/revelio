-- 0024: a dealer says who they are. 0023 let these be empty because closing the account blanks them;
-- it let them be empty for a live dealer too. Now only for one whose account is closed.
ALTER TABLE dealers ADD CONSTRAINT dealers_live_has_details CHECK (
  deleted_at IS NOT NULL
  OR num_nulls(business_name, gstin, contact_name, contact_phone, evidence_ref) = 0
);
