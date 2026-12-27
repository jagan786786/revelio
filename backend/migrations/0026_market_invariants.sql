-- 0026: a market figure is only shown while everything it rests on is worked out, and an invoice is
-- known by what the reviewer read on it. docs/design-review.md, section 17.

-- 1. The source of this observation has changed and wasn't read again yet. Set on the transaction of
-- the change; its months aren't shown until the observation has caught up.
ALTER TABLE market_observations ADD COLUMN is_stale boolean NOT NULL DEFAULT false;

-- 2. Whose showroom it was, and where, on the transaction that reviewed the quote or purchase. The
-- figures may only get to it later, when the showroom has moved or has another owner.
CREATE TABLE market_origins (
  source_type     text NOT NULL CHECK (source_type IN ('showroom_offer', 'purchase_report')),
  source_id       text NOT NULL,
  rto_code        text NOT NULL REFERENCES rtos (code),
  dealer_id       uuid REFERENCES dealers (id),        -- null = nobody we knew
  dealer_certain  boolean NOT NULL DEFAULT false,      -- as on market_observations
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_type, source_id),
  CHECK (dealer_id IS NOT NULL OR NOT dealer_certain)
);
-- What the figures already know. Earlier reviews they never got to have no row: for those the
-- showroom as it is now stays the best we can say.
INSERT INTO market_origins (source_type, source_id, rto_code, dealer_id, dealer_certain)
SELECT DISTINCT ON (source_type, source_id)
       source_type, source_id, rto_code, dealer_id, dealer_certain
  FROM market_observations ORDER BY source_type, source_id, dealer_id IS NULL, source_version;

-- 3. The date the reviewer read on the invoice. The buyer's own date decided until now in which
-- financial year an invoice number belongs, so a wrong one let the same invoice count twice.
ALTER TABLE purchase_reports ADD COLUMN invoice_date date;
-- Who wrote that invoice, decided once: on the approval. The showroom may go to another dealer later.
-- Null: nobody we knew had the showroom.
ALTER TABLE purchase_reports ADD COLUMN seller_dealer_id uuid REFERENCES dealers (id);

-- Approved without that date: to be checked again. Nothing is deleted, and until then they don't
-- count: their observations are stale, and an event has them read again.
CREATE TEMP TABLE unverified ON COMMIT DROP AS
  SELECT id, version + 1 AS version FROM purchase_reports
   WHERE status = 'approved' AND withdrawn_at IS NULL AND deleted_at IS NULL;
UPDATE purchase_reports r
   SET status = 'received', invoice_key = NULL, quote_confirmed = false, reason = NULL,
       reviewed_by = NULL, reviewed_at = NULL, version = u.version
  FROM unverified u WHERE r.id = u.id;
UPDATE market_observations o SET is_stale = true
  FROM unverified u
 WHERE o.source_type = 'purchase_report' AND o.source_id = u.id::text AND o.is_current;
INSERT INTO admin_activity (created_by, action, entity_type, entity_id, details)
SELECT 'migration 0026', 'purchase_report.check_again', 'purchase_report', id::text,
       jsonb_build_object('reason', 'the invoice date was never checked')
  FROM unverified;
INSERT INTO outbox_events (kind, payload)
SELECT 'market.source_changed',
       jsonb_build_object('eventId', gen_random_uuid(), 'sourceType', 'purchase_report',
                          'sourceId', id, 'version', version)
  FROM unverified;

ALTER TABLE purchase_reports ADD CONSTRAINT purchase_reports_invoice_date_check
  CHECK (status <> 'approved' OR invoice_date IS NOT NULL OR withdrawn_at IS NOT NULL
         OR deleted_at IS NOT NULL);
DROP INDEX purchase_reports_invoice_once_idx;
-- Once for each showroom, and once for each dealer, whose showrooms share their numbers. A dealer we
-- heard of later is compared when a purchase is approved (purchase-report.pg-repository.ts).
CREATE UNIQUE INDEX purchase_reports_invoice_once_idx ON purchase_reports
  (invoice_key, showroom_id, (extract(year FROM invoice_date - interval '3 months')))
  WHERE status = 'approved' AND withdrawn_at IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX purchase_reports_invoice_once_a_dealer_idx ON purchase_reports
  (invoice_key, seller_dealer_id, (extract(year FROM invoice_date - interval '3 months')))
  WHERE status = 'approved' AND withdrawn_at IS NULL AND deleted_at IS NULL
        AND seller_dealer_id IS NOT NULL;
