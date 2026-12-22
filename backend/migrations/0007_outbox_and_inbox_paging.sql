-- 0007: events that must not be lost (transactional outbox), and an index for paging the
-- admin inbox over every status.

-- An event is written in the same transaction as the change it describes, then delivered by
-- the API, retrying until it succeeds. Payloads hold ids only, never personal data: the
-- handler looks up what it needs, so a closed account's details can't linger here.
CREATE TABLE outbox_events (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind             text NOT NULL CHECK (length(kind) BETWEEN 3 AND 80),
  payload          jsonb NOT NULL,
  attempts         integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  last_error       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  delivered_at     timestamptz
);
-- Workers only ever look for undelivered events, oldest due first.
CREATE INDEX outbox_events_due_idx ON outbox_events (next_attempt_at, id) WHERE delivered_at IS NULL;

CREATE INDEX enquiries_created_idx ON enquiries (created_at DESC, id DESC) WHERE deleted_at IS NULL;
