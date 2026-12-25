import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import type {
  CheckedChannel,
  ConfirmOutcome,
  ContactCheckRepository,
  ContactToCheck,
  EmailCheck,
  Refusal,
  StartOutcome,
  StatementOutcome,
  WhatsAppStatement,
} from "./contact-check.repository.js";

const MAX_TRIES = 5;

/** `channel` is one of two fixed words, never input. Locked, so that it can't change meanwhile. */
const showroomSql = (channel: CheckedChannel) => `
  SELECT s.name, s.${channel} AS address, s.${channel}_version AS version, entered.created_by AS author
    FROM showrooms s
    LEFT JOIN showroom_contact_entries entered
      ON entered.showroom_id = s.id AND entered.channel = '${channel}'
     AND entered.contact_version = s.${channel}_version
   WHERE s.id = $1 FOR SHARE OF s`;
const SQL_SHOWROOM = { email: showroomSql("email"), whatsapp: showroomSql("whatsapp") } as const;

const SQL_START = `
  INSERT INTO showroom_email_checks (showroom_id, email, email_version, code_hash, created_by)
  VALUES ($1, $2, $3, $4, $5) RETURNING id`;
// Only the latest code counts, for a day, and only while the address hasn't been changed.
const SQL_LATEST = `
  SELECT id, code_hash, tries < ${String(MAX_TRIES)} AND confirmed_at IS NULL
         AND email_version = $2 AND created_at > now() - interval '1 day' AS usable
    FROM showroom_email_checks WHERE showroom_id = $1
   ORDER BY id DESC LIMIT 1 FOR UPDATE`;
const SQL_WRONG = `UPDATE showroom_email_checks SET tries = tries + 1 WHERE id = $1`;
const SQL_CONFIRMED = `UPDATE showroom_email_checks SET confirmed_at = now() WHERE id = $1`;
const SQL_STATE = `
  INSERT INTO showroom_whatsapp_checks
    (showroom_id, whatsapp, whatsapp_version, confirmed_how, created_by, confirmed_at)
  VALUES ($1, $2, $3, $4, $5, now())`;

type ShowroomRow = { name: string; address: string | null; version: number; author: string | null };
type Checkable = ContactToCheck & { version: number };

export class PostgresContactCheckRepository implements ContactCheckRepository {
  constructor(
    private readonly pool: Pool,
    /** Whoever typed it can't confirm it. */
    private readonly secondPerson: boolean,
  ) {}

  startEmail(
    { showroomId, codeHash, by }: EmailCheck,
    send: (contact: ContactToCheck, checkId: number) => Promise<void>,
  ): Promise<StartOutcome> {
    return withOpenAccount(this.pool, by, async (client) => {
      const found = await this.checkable(client, "email", showroomId, by);
      if (typeof found === "string") return found;
      const { name, address, version } = found;
      const values = [showroomId, address, version, codeHash, by];
      const stored = await client.query<{ id: number }>(SQL_START, values);
      await send({ name, address }, stored.rows[0]?.id ?? 0);
      return "sent";
    });
  }

  confirmEmail({ showroomId, codeHash, by }: EmailCheck): Promise<ConfirmOutcome> {
    return withOpenAccount(this.pool, by, async (client) => {
      const found = await this.checkable(client, "email", showroomId, by);
      // An address that is gone has no code any more either.
      if (found === "no_address") return "no_code";
      if (typeof found === "string") return found;
      const { rows } = await client.query<{ id: number; code_hash: string; usable: boolean }>(
        SQL_LATEST,
        [showroomId, found.version],
      );
      const check = rows[0];
      if (!check?.usable) return "no_code";
      if (check.code_hash !== codeHash) {
        await client.query(SQL_WRONG, [check.id]);
        return "wrong_code";
      }
      await client.query(SQL_CONFIRMED, [check.id]);
      await recordConfirmed(client, "email", showroomId, by);
      return "confirmed";
    });
  }

  confirmWhatsApp({ showroomId, whatsapp, how, by }: WhatsAppStatement): Promise<StatementOutcome> {
    return withOpenAccount(this.pool, by, async (client) => {
      const found = await this.checkable(client, "whatsapp", showroomId, by);
      if (typeof found === "string") return found;
      if (found.address !== whatsapp) return "changed";
      await client.query(SQL_STATE, [showroomId, whatsapp, found.version, how, by]);
      await recordConfirmed(client, "whatsapp", showroomId, by);
      return "confirmed";
    });
  }

  /** What the showroom has now, if this person may confirm it. */
  private async checkable(
    client: PoolClient,
    channel: CheckedChannel,
    showroomId: string,
    by: string,
  ): Promise<Checkable | Refusal> {
    const { rows } = await client.query<ShowroomRow>(SQL_SHOWROOM[channel], [showroomId]);
    const showroom = rows[0];
    if (!showroom) return "not_found";
    const { name, address, version, author } = showroom;
    if (address === null) return "no_address";
    if (this.secondPerson && author === null) return "unknown_author";
    if (this.secondPerson && author === by) return "own";
    return { name, address, version };
  }
}

const recordConfirmed = (
  client: PoolClient,
  channel: CheckedChannel,
  showroomId: string,
  by: string,
) =>
  recordActivity(client, {
    by,
    action: `showroom.${channel}_confirmed`,
    entity: "showroom",
    entityId: showroomId,
  });
