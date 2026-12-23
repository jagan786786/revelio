-- 0008: fixing mistakes in prices and quotes, and a log of what admins change.

-- A wrong price or quote is WITHDRAWN, never removed: the row stays with the reason, and no
-- buyer-facing read sees it. The no-overlap rule then only concerns live versions, so a
-- corrected one can take the same dates.
ALTER TABLE ex_showroom_prices
  ADD COLUMN withdrawn_at     timestamptz,
  ADD COLUMN withdrawn_reason text CHECK (length(withdrawn_reason) BETWEEN 3 AND 300),
  ADD CONSTRAINT ex_showroom_prices_withdrawn_with_reason
    CHECK ((withdrawn_at IS NULL) = (withdrawn_reason IS NULL)),
  DROP CONSTRAINT ex_showroom_prices_variant_id_state_code_valid_during_excl,
  ADD CONSTRAINT ex_showroom_prices_no_overlap
    EXCLUDE USING gist (variant_id WITH =, state_code WITH =, valid_during WITH &&)
    WHERE (withdrawn_at IS NULL);

ALTER TABLE showroom_offers
  ADD COLUMN withdrawn_at     timestamptz,
  ADD COLUMN withdrawn_reason text CHECK (length(withdrawn_reason) BETWEEN 3 AND 300),
  ADD CONSTRAINT showroom_offers_withdrawn_with_reason
    CHECK ((withdrawn_at IS NULL) = (withdrawn_reason IS NULL)),
  DROP CONSTRAINT showroom_offers_showroom_id_variant_id_valid_during_excl,
  ADD CONSTRAINT showroom_offers_no_overlap
    EXCLUDE USING gist (showroom_id WITH =, variant_id WITH =, valid_during WITH &&)
    WHERE (withdrawn_at IS NULL);

-- Who changed what. Written in the same transaction as the change, so there is never one
-- without the other. Details hold ids and business values, never a buyer's personal data.
CREATE TABLE admin_activity (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_by   text NOT NULL,  -- the staff member: a Clerk user id, or 'erased'
  action       text NOT NULL CHECK (length(action) BETWEEN 3 AND 60),
  entity_type  text NOT NULL CHECK (length(entity_type) BETWEEN 3 AND 40),
  entity_id    text NOT NULL,
  details      jsonb NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_activity_entity_idx ON admin_activity (entity_type, entity_id, id DESC);
CREATE INDEX admin_activity_created_by_idx ON admin_activity (created_by);
