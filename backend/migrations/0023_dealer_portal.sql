-- 0023: the dealer portal: who a dealer is, their branches and people, stock, private quote requests,
-- and test drives. The showroom catalogue, public quotes and enquiries stay where they are: a branch
-- is a dealer's claim on an existing showroom, and a chosen answer becomes an ordinary enquiry.

-- A dealership, from its application on. The person who applied owns it.
CREATE TYPE dealer_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');
CREATE TABLE dealers (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           text NOT NULL,
  idempotency_key   text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  input_hash        text NOT NULL,
  -- Null, like the rest of who they are, once the owner's account is closed.
  business_name     text CHECK (length(business_name) BETWEEN 2 AND 120),
  -- Null once the owner's account is closed: a sole trader's GSTIN names a person.
  gstin             text CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$'),
  contact_name      text CHECK (length(contact_name) BETWEEN 2 AND 80),
  contact_phone     text CHECK (contact_phone ~ '^\+91[0-9]{10}$'),
  -- Where the papers are. Only administrators who verify dealers read it.
  evidence_ref      text CHECK (length(evidence_ref) BETWEEN 3 AND 500),
  status            dealer_status NOT NULL DEFAULT 'pending',
  -- Why it was rejected or suspended: the dealer reads it.
  reason            text CHECK (length(reason) BETWEEN 3 AND 300),
  version           integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at        timestamptz NOT NULL DEFAULT now(),
  status_changed_at timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  UNIQUE (user_id, idempotency_key),
  CHECK (status IN ('pending', 'approved') OR reason IS NOT NULL)
);
-- One at a time; after a rejection they may apply again.
CREATE UNIQUE INDEX dealers_one_each_idx ON dealers (user_id)
  WHERE status <> 'rejected' AND deleted_at IS NULL;
CREATE INDEX dealers_list_idx ON dealers (created_at DESC, id DESC) WHERE deleted_at IS NULL;

CREATE TYPE branch_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TABLE dealer_branches (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id         uuid NOT NULL REFERENCES dealers (id),
  showroom_id       text NOT NULL REFERENCES showrooms (id),
  status            branch_status NOT NULL DEFAULT 'pending',
  reason            text CHECK (length(reason) BETWEEN 3 AND 300),
  evidence_ref      text CHECK (length(evidence_ref) BETWEEN 3 AND 500),
  version           integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by        text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'rejected' OR reason IS NOT NULL)
);
-- A showroom has one dealer, and a dealer asks for it once.
CREATE UNIQUE INDEX dealer_branches_showroom_idx ON dealer_branches (showroom_id)
  WHERE status = 'approved';
CREATE UNIQUE INDEX dealer_branches_once_idx ON dealer_branches (dealer_id, showroom_id)
  WHERE status <> 'rejected';

-- In order of what they may do: an owner everything at every branch, a manager everything at one, an
-- agent only what is assigned to them.
CREATE TYPE dealer_role AS ENUM ('owner', 'manager', 'agent');
CREATE TABLE dealer_memberships (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id     uuid NOT NULL REFERENCES dealers (id),
  branch_id     uuid REFERENCES dealer_branches (id),  -- null for the owner
  user_id       text NOT NULL,
  role          dealer_role NOT NULL,
  display_name  text CHECK (length(display_name) BETWEEN 2 AND 80),
  created_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  CHECK ((role = 'owner') = (branch_id IS NULL))
);
CREATE UNIQUE INDEX dealer_memberships_branch_idx ON dealer_memberships (branch_id, user_id)
  WHERE deleted_at IS NULL AND branch_id IS NOT NULL;
CREATE UNIQUE INDEX dealer_memberships_owner_idx ON dealer_memberships (dealer_id)
  WHERE deleted_at IS NULL AND role = 'owner';
CREATE INDEX dealer_memberships_user_idx ON dealer_memberships (user_id) WHERE deleted_at IS NULL;

-- How someone joins a branch: a code the owner passes on, used once. Only its hash is kept.
CREATE TABLE dealer_invitations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id     uuid NOT NULL REFERENCES dealer_branches (id),
  role          dealer_role NOT NULL CHECK (role <> 'owner'),
  -- Moves to the membership when they join; blanked when it is withdrawn.
  display_name  text CHECK (length(display_name) BETWEEN 2 AND 80),
  code_hash     text NOT NULL UNIQUE,
  expires_at    timestamptz NOT NULL,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  accepted_at   timestamptz,
  membership_id uuid REFERENCES dealer_memberships (id),
  withdrawn_at  timestamptz
);
CREATE INDEX dealer_invitations_branch_idx ON dealer_invitations (branch_id);

-- What a branch says it has. Buyers see "in stock" or a waiting time, never the count.
CREATE TABLE inventory (
  branch_id     uuid NOT NULL REFERENCES dealer_branches (id),
  variant_id    text NOT NULL REFERENCES variants (id),
  available     integer NOT NULL CHECK (available BETWEEN 0 AND 1000),
  waiting_days  integer CHECK (waiting_days BETWEEN 0 AND 730),
  confirmed_at  timestamptz NOT NULL DEFAULT now(),
  version       integer NOT NULL DEFAULT 1 CHECK (version > 0),
  counted_by    text NOT NULL,
  PRIMARY KEY (branch_id, variant_id)
);

-- A buyer asks some branches for their best price, without saying who they are.
CREATE TABLE quote_requests (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          text NOT NULL,
  idempotency_key  text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  input_hash       text NOT NULL,
  variant_id       text NOT NULL REFERENCES variants (id),
  pincode          char(6) NOT NULL REFERENCES pincodes (pincode),
  owner_type       owner_type NOT NULL,
  payment_mode     payment_mode NOT NULL,
  has_exchange     boolean NOT NULL DEFAULT false,
  deadline         timestamptz NOT NULL,
  cancelled_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  -- The choice, with its consent, and the enquiry it made: all of them or none.
  selected_id      uuid,
  selected_version integer,
  consented_at     timestamptz,
  enquiry_id       uuid UNIQUE REFERENCES enquiries (id),
  deleted_at       timestamptz,
  UNIQUE (user_id, idempotency_key),
  CHECK (deadline > created_at),
  CHECK (num_nonnulls(selected_id, selected_version, consented_at, enquiry_id) IN (0, 4)),
  CHECK (selected_id IS NULL OR cancelled_at IS NULL)
);
CREATE INDEX quote_requests_mine_idx ON quote_requests (user_id, created_at DESC, id DESC);

-- One row for each branch that was asked: its own thread, which is all that branch ever sees.
CREATE TABLE request_branches (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id       uuid NOT NULL REFERENCES quote_requests (id),
  branch_id        uuid NOT NULL REFERENCES dealer_branches (id),
  assigned_to      uuid REFERENCES dealer_memberships (id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, branch_id),
  UNIQUE (id, request_id)
);
CREATE INDEX request_branches_branch_idx ON request_branches (branch_id, created_at DESC, id DESC);

CREATE TABLE dealer_responses (
  request_branch_id  uuid PRIMARY KEY REFERENCES request_branches (id),
  current_version    integer NOT NULL DEFAULT 1 CHECK (current_version > 0),
  first_answered_at  timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
-- A quotation. Never changed: a new price is a new version, and the buyer can see both.
CREATE TABLE response_versions (
  request_branch_id  uuid NOT NULL REFERENCES dealer_responses (request_branch_id),
  version            integer NOT NULL CHECK (version > 0),
  input_hash         text NOT NULL,
  charges            jsonb NOT NULL,   -- [{code, amountPaise}]
  benefits           jsonb NOT NULL,   -- [{kind, description, valuePaise, conditions}]
  waiting_days       integer CHECK (waiting_days BETWEEN 0 AND 730),
  valid_until        date NOT NULL,    -- the last day it can be had
  payable_paise      bigint NOT NULL CHECK (payable_paise >= 0),
  audit              jsonb,            -- against the fair price of that day, where we have one
  quoted_by          text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_branch_id, version)
);
ALTER TABLE quote_requests
  ADD FOREIGN KEY (selected_id, id) REFERENCES request_branches (id, request_id),
  ADD FOREIGN KEY (selected_id, selected_version)
      REFERENCES response_versions (request_branch_id, version);

CREATE FUNCTION keep_response_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF to_jsonb(NEW) - 'quoted_by' IS DISTINCT FROM to_jsonb(OLD) - 'quoted_by' THEN
    RAISE EXCEPTION 'a dealer''s quotation is never changed: add a new version';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER response_versions_fixed BEFORE UPDATE ON response_versions
  FOR EACH ROW EXECUTE FUNCTION keep_response_version();

-- What a branch does with an enquiry, and whether the car was really bought there: the dealer says
-- so, and it counts once the buyer agrees.
ALTER TABLE enquiries
  -- The dealer's branch that ran the showroom when the buyer agreed to share their details. Null:
  -- no dealer did, and it stays with our team. A later dealer of the showroom never gets it.
  ADD COLUMN branch_id              uuid REFERENCES dealer_branches (id),
  ADD COLUMN assigned_to            uuid REFERENCES dealer_memberships (id),
  ADD COLUMN contacted_at           timestamptz,
  ADD COLUMN sale_reported_at       timestamptz,
  ADD COLUMN purchase_answer        boolean,
  ADD COLUMN purchase_answered_at   timestamptz,
  ADD CHECK ((purchase_answer IS NULL) = (purchase_answered_at IS NULL)),
  -- The buyer answers a question: without the dealer's report there is none.
  ADD CHECK (purchase_answer IS NULL OR sale_reported_at IS NOT NULL),
  -- The enquiry of a chosen price has a key with a colon. A buyer's own key can't have one, so the
  -- two never meet.
  DROP CONSTRAINT enquiries_idempotency_key_check,
  ADD CONSTRAINT enquiries_idempotency_key_check CHECK (
    idempotency_key ~ '^([A-Za-z0-9_-]{8,64}|quote-request:[0-9a-f-]{36})$');
CREATE INDEX enquiries_branch_idx ON enquiries (branch_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE FUNCTION keep_enquiry_recipient() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'who an enquiry was sent to is never changed: the buyer agreed to that one';
END $$;
CREATE TRIGGER enquiries_recipient_fixed BEFORE UPDATE ON enquiries
  FOR EACH ROW WHEN (OLD.branch_id IS DISTINCT FROM NEW.branch_id
                     OR OLD.showroom_id IS DISTINCT FROM NEW.showroom_id)
  EXECUTE FUNCTION keep_enquiry_recipient();

-- Test drives: a demo car, the times it can be driven, and who has one of them.
CREATE TABLE demo_cars (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id     uuid NOT NULL REFERENCES dealer_branches (id),
  variant_id    text NOT NULL REFERENCES variants (id),
  label         text NOT NULL CHECK (length(label) BETWEEN 2 AND 60),
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  withdrawn_at  timestamptz,
  UNIQUE (id, branch_id)
);
CREATE INDEX demo_cars_branch_idx ON demo_cars (branch_id) WHERE withdrawn_at IS NULL;

CREATE TABLE test_drive_slots (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id     uuid NOT NULL,
  demo_car_id   uuid NOT NULL,
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  withdrawn_at  timestamptz,
  FOREIGN KEY (demo_car_id, branch_id) REFERENCES demo_cars (id, branch_id),
  CHECK (ends_at > starts_at),
  -- A car can't be in two places.
  EXCLUDE USING gist (demo_car_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
    WHERE (withdrawn_at IS NULL)
);
CREATE INDEX test_drive_slots_branch_idx ON test_drive_slots (branch_id, starts_at)
  WHERE withdrawn_at IS NULL;

CREATE TYPE test_drive_status AS ENUM ('confirmed', 'cancelled', 'done', 'no_show');
CREATE TABLE test_drives (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           text NOT NULL,
  idempotency_key   text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_-]{8,64}$'),
  input_hash        text NOT NULL,
  slot_id           uuid NOT NULL REFERENCES test_drive_slots (id),
  -- Null once blanked.
  buyer_name        text CHECK (length(buyer_name) BETWEEN 2 AND 80),
  phone             text CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  consented_at      timestamptz NOT NULL DEFAULT now(),
  status            test_drive_status NOT NULL DEFAULT 'confirmed',
  cancelled_by      text CHECK (cancelled_by IN ('buyer', 'branch')),
  reason            text CHECK (length(reason) BETWEEN 3 AND 300),
  assigned_to       uuid REFERENCES dealer_memberships (id),
  version           integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  UNIQUE (user_id, idempotency_key),
  CHECK ((status = 'cancelled') = (cancelled_by IS NOT NULL))
);
-- One booking per slot. The second of two at the same moment waits for the first, and fails.
CREATE UNIQUE INDEX test_drives_slot_idx ON test_drives (slot_id)
  WHERE status <> 'cancelled' AND deleted_at IS NULL;
CREATE INDEX test_drives_mine_idx ON test_drives (user_id, created_at DESC);

ALTER TYPE notification_kind ADD VALUE 'dealership';
ALTER TYPE notification_kind ADD VALUE 'quote_request';
ALTER TYPE notification_kind ADD VALUE 'test_drive';
ALTER TYPE notification_kind ADD VALUE 'lead';
