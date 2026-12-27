-- 0027: when each piece of background work last got something done, so that the API notices when the
-- process that does it has died or hangs. docs/design-review.md, section 19.
CREATE TABLE background_jobs (
  name           text PRIMARY KEY,
  every_seconds  integer NOT NULL CHECK (every_seconds > 0),  -- how often it is meant to
  first_seen_at  timestamptz NOT NULL DEFAULT now(),
  succeeded_at   timestamptz,
  failed_at      timestamptz                                  -- why is in the log
);
