-- 0011: tax rules and insurance ranges become versions an admin can replace, with undo.
-- Nothing is edited in place: a new version starts on its date and names the one it replaces.

ALTER TABLE tax_rules
  ADD COLUMN replaces_id  bigint REFERENCES tax_rules (id),
  -- When the replaced version was due to end (null = never), so undoing can put it back.
  ADD COLUMN replaced_until date,
  ADD COLUMN withdrawn_at timestamptz;
-- One live replacement per rule, whatever two admins do at the same moment.
CREATE UNIQUE INDEX tax_rules_one_replacement_idx ON tax_rules (replaces_id)
  WHERE withdrawn_at IS NULL;

ALTER TABLE insurance_bands
  ADD COLUMN withdrawn_at timestamptz,
  DROP CONSTRAINT insurance_bands_state_code_valid_during_excl,
  ADD CONSTRAINT insurance_bands_no_overlap
    EXCLUDE USING gist (state_code WITH =, valid_during WITH &&) WHERE (withdrawn_at IS NULL);
