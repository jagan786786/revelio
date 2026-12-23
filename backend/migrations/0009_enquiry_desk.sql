-- 0009: working through enquiries: why one was closed, reopening, and staff notes.

ALTER TABLE enquiries
  ADD COLUMN close_reason text
    CHECK (close_reason IN ('bought', 'not_interested', 'no_answer', 'duplicate', 'other')),
  ADD CONSTRAINT enquiries_reason_only_when_closed
    CHECK (close_reason IS NULL OR status = 'closed');

-- What staff wrote while helping a buyer. It is about the buyer, so closing their account
-- blanks it with the rest, and their data export includes it.
CREATE TABLE enquiry_notes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id  uuid NOT NULL REFERENCES enquiries (id),
  body        text CHECK (length(body) BETWEEN 1 AND 1000),
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz,
  CONSTRAINT enquiry_notes_body_unless_deleted CHECK (deleted_at IS NOT NULL OR body IS NOT NULL)
);
CREATE INDEX enquiry_notes_enquiry_idx ON enquiry_notes (enquiry_id, id) WHERE deleted_at IS NULL;
CREATE INDEX enquiry_notes_created_by_idx ON enquiry_notes (created_by);
