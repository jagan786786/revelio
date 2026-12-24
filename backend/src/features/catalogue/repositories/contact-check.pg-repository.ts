import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import type {
  CheckedChannel,
  ConfirmOutcome,
  ContactCheck,
  ContactCheckRepository,
  ContactToCheck,
  StartOutcome,
} from "./contact-check.repository.js";

const MAX_TRIES = 5;

type ShowroomRow = { name: string; address: string | null; version: number };

/** The same statements for both; `channel` is one of two fixed words, never input. */
const statements = (channel: CheckedChannel) => ({
  // Locked, so that it can't change between reading it and using it.
  showroom: `SELECT name, ${channel} AS address, ${channel}_version AS version
               FROM showrooms WHERE id = $1 FOR SHARE`,
  start: `
    INSERT INTO showroom_${channel}_checks
      (showroom_id, ${channel}, ${channel}_version, code_hash, created_by)
    VALUES ($1, $2, $3, $4, $5) RETURNING id`,
  // Only the latest code counts, for a day, and only while the address hasn't been changed.
  latest: `
    SELECT id, code_hash, tries < ${String(MAX_TRIES)} AND confirmed_at IS NULL
           AND ${channel}_version = $2 AND created_at > now() - interval '1 day' AS usable
      FROM showroom_${channel}_checks WHERE showroom_id = $1
     ORDER BY id DESC LIMIT 1 FOR UPDATE`,
  wrong: `UPDATE showroom_${channel}_checks SET tries = tries + 1 WHERE id = $1`,
  confirmed: `UPDATE showroom_${channel}_checks SET confirmed_at = now() WHERE id = $1`,
});
const SQL = { email: statements("email"), whatsapp: statements("whatsapp") } as const;

// Who typed what the showroom has now: the last save that changed it. Showrooms saved before that
// was recorded: everybody who ever saved them.
const SQL_TYPED_BY = `
  WITH saves AS (
    SELECT id, created_by, coalesce(details->'contact' ? $2, false) AS typed FROM admin_activity
     WHERE entity_type = 'showroom' AND entity_id = $1
       AND action IN ('showroom.added', 'showroom.updated'))
  SELECT coalesce((SELECT created_by = $3 FROM saves WHERE typed ORDER BY id DESC LIMIT 1),
                  (SELECT bool_or(created_by = $3) FROM saves), false) AS own`;

export class PostgresContactCheckRepository implements ContactCheckRepository {
  constructor(
    private readonly pool: Pool,
    /** Whoever typed it can't confirm it. */
    private readonly secondPerson: boolean,
  ) {}

  start(
    { channel, showroomId, codeHash, by }: ContactCheck,
    send: (contact: ContactToCheck, checkId: number) => Promise<void>,
  ): Promise<StartOutcome> {
    return withOpenAccount(this.pool, by, async (client) => {
      const { rows } = await client.query<ShowroomRow>(SQL[channel].showroom, [showroomId]);
      const showroom = rows[0];
      if (!showroom) return "not_found";
      const { name, address, version } = showroom;
      if (address === null) return "no_address";
      if (await this.isOwn(client, channel, showroomId, by)) return "own";
      const values = [showroomId, address, version, codeHash, by];
      const stored = await client.query<{ id: number }>(SQL[channel].start, values);
      await send({ name, address }, stored.rows[0]?.id ?? 0);
      return "sent";
    });
  }

  confirm({ channel, showroomId, codeHash, by }: ContactCheck): Promise<ConfirmOutcome> {
    const sql = SQL[channel];
    return withOpenAccount(this.pool, by, async (client) => {
      const showroom = await client.query<ShowroomRow>(sql.showroom, [showroomId]);
      if (!showroom.rows[0]) return "not_found";
      if (await this.isOwn(client, channel, showroomId, by)) return "own";
      const { rows } = await client.query<{ id: number; code_hash: string; usable: boolean }>(
        sql.latest,
        [showroomId, showroom.rows[0].version],
      );
      const check = rows[0];
      if (!check?.usable) return "no_code";
      if (check.code_hash !== codeHash) {
        await client.query(sql.wrong, [check.id]);
        return "wrong_code";
      }
      await client.query(sql.confirmed, [check.id]);
      await recordActivity(client, {
        by,
        action: `showroom.${channel}_confirmed`,
        entity: "showroom",
        entityId: showroomId,
      });
      return "confirmed";
    });
  }

  private async isOwn(
    client: PoolClient,
    channel: CheckedChannel,
    showroomId: string,
    by: string,
  ): Promise<boolean> {
    if (!this.secondPerson) return false;
    const { rows } = await client.query<{ own: boolean }>(SQL_TYPED_BY, [showroomId, channel, by]);
    return rows[0]?.own ?? false;
  }
}
