-- 0019: a showroom's WhatsApp number is confirmed like its email address (0018): staff send buyers'
-- details there, so a number that was only typed in isn't enough. A table of its own, so that the
-- API before this one still reads the email's right.
ALTER TABLE showrooms ADD COLUMN whatsapp_version integer NOT NULL DEFAULT 1;

CREATE FUNCTION count_showroom_whatsapp_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.whatsapp_version := OLD.whatsapp_version + 1;
  RETURN NEW;
END $$;
CREATE TRIGGER showroom_whatsapp_changed BEFORE UPDATE ON showrooms
  FOR EACH ROW WHEN (OLD.whatsapp IS DISTINCT FROM NEW.whatsapp)
  EXECUTE FUNCTION count_showroom_whatsapp_change();

CREATE TABLE showroom_whatsapp_checks (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  showroom_id       text NOT NULL REFERENCES showrooms (id),
  whatsapp          text NOT NULL,
  -- showrooms.whatsapp_version when the code was made.
  whatsapp_version  integer NOT NULL,
  code_hash         text NOT NULL,
  tries             integer NOT NULL DEFAULT 0,
  created_by        text NOT NULL,  -- a Clerk user id, or 'erased'
  created_at        timestamptz NOT NULL DEFAULT now(),
  confirmed_at      timestamptz
);
CREATE INDEX showroom_whatsapp_checks_showroom_idx ON showroom_whatsapp_checks (showroom_id, id);
CREATE INDEX showroom_whatsapp_checks_created_by_idx ON showroom_whatsapp_checks (created_by);
