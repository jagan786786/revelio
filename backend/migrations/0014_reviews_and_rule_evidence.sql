-- 0014: nothing reaches buyers on one person's typing alone.
--
-- Quotes: a reviewer approves or rejects each version, naming the evidence they looked at.
-- Buyers see approved versions only, so quotes recorded BEFORE this migration wait for a review
-- too: go through "To review" on the Showroom quotes page right after deploying.
CREATE TYPE review_decision AS ENUM ('approved', 'rejected');

ALTER TABLE showroom_offers
  -- Goes up with every review: a decision made on a page someone else has since decided on is
  -- refused instead of silently winning.
  ADD COLUMN version     integer NOT NULL DEFAULT 1 CHECK (version > 0),
  -- The latest decision, kept here so every buyer-facing read can filter on it. Null = waiting.
  ADD COLUMN review      review_decision,
  -- The wrong version this one corrects. It starts with no decision of its own.
  ADD COLUMN replaces_id bigint REFERENCES showroom_offers (id);

-- Every decision ever made. A correction is a new quote, so the review of the wrong one stays.
CREATE TABLE offer_reviews (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id          bigint NOT NULL REFERENCES showroom_offers (id),
  reviewed_version  integer NOT NULL CHECK (reviewed_version > 0),
  decision          review_decision NOT NULL,
  reviewer_id       text NOT NULL,  -- a Clerk user id, or 'erased'
  reviewed_at       timestamptz NOT NULL DEFAULT now(),
  -- Where the proforma or photo is kept. Private: only reviewers read it.
  evidence_ref      text CHECK (length(evidence_ref) BETWEEN 3 AND 500),
  reason            text CHECK (length(reason) BETWEEN 3 AND 300),
  UNIQUE (offer_id, reviewed_version),  -- one decision for each version, whoever is quicker
  CHECK (decision = 'rejected' OR evidence_ref IS NOT NULL),
  CHECK (decision = 'approved' OR reason IS NOT NULL)
);
CREATE INDEX offer_reviews_reviewer_idx ON offer_reviews (reviewer_id);
CREATE INDEX showroom_offers_to_review_idx ON showroom_offers (id)
  WHERE review IS NULL AND withdrawn_at IS NULL;

-- Tax rules: who issued the rule, and who here checked it against the source.
ALTER TABLE tax_rules
  ADD COLUMN issuing_authority text CHECK (length(issuing_authority) BETWEEN 3 AND 200),
  ADD COLUMN reviewed_by       text,
  ADD COLUMN reviewed_at       timestamptz,
  ADD CONSTRAINT tax_rules_review_is_whole
    CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)
           AND (reviewed_at IS NULL OR issuing_authority IS NOT NULL));

-- 0013's rates were entered from the order itself. Everything else came from secondary sources
-- and stays without an authority until someone finds the original.
UPDATE tax_rules
   SET issuing_authority = 'Government of Telangana, Transport, Roads and Buildings Department'
 WHERE source_reference LIKE 'G.O.Ms. No. 53%';

-- A car offered to buyers has a real name (its id, model, fuel and gearbox can't be empty).
ALTER TABLE variants ADD CONSTRAINT variants_name_not_blank CHECK (length(trim(name)) > 0);

-- When a stored event should first go out. next_attempt_at moves with every retry, so it can't
-- say how late one is; created_at is too early for one held until a later day.
ALTER TABLE outbox_events ADD COLUMN due_at timestamptz NOT NULL DEFAULT now();
UPDATE outbox_events SET due_at = created_at WHERE delivered_at IS NOT NULL OR attempts > 0;
