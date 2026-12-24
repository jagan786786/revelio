import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import type {
  ConfirmOutcome,
  ShowroomEmailCheckRepository,
  ShowroomToCheck,
} from "./showroom-email-check.repository.js";

const MAX_TRIES = 5;

type ShowroomRow = { name: string; email: string | null; email_version: number };

// Locked, so that the address can't change between reading it and using it.
const SQL_SHOWROOM = `SELECT name, email, email_version FROM showrooms WHERE id = $1 FOR SHARE`;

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

export class PostgresShowroomEmailCheckRepository implements ShowroomEmailCheckRepository {
  constructor(private readonly pool: Pool) {}

  start(
    { showroomId, codeHash, by }: { showroomId: string; codeHash: string; by: string },
    send: (showroom: ShowroomToCheck, checkId: number) => Promise<void>,
  ): Promise<"sent" | "not_found" | "no_email"> {
    return withOpenAccount(this.pool, by, async (client) => {
      const { rows } = await client.query<ShowroomRow>(SQL_SHOWROOM, [showroomId]);
      const showroom = rows[0];
      if (!showroom) return "not_found";
      const { name, email } = showroom;
      if (email === null) return "no_email";
      const stored = await client.query<{ id: number }>(SQL_START, [
        showroomId,
        email,
        showroom.email_version,
        codeHash,
        by,
      ]);
      await send({ name, email }, stored.rows[0]?.id ?? 0);
      return "sent";
    });
  }

  confirm({
    showroomId,
    codeHash,
    by,
  }: {
    showroomId: string;
    codeHash: string;
    by: string;
  }): Promise<ConfirmOutcome> {
    return withOpenAccount(this.pool, by, async (client) => {
      const showroom = await client.query<ShowroomRow>(SQL_SHOWROOM, [showroomId]);
      if (!showroom.rows[0]) return "not_found";
      const { rows } = await client.query<{ id: number; code_hash: string; usable: boolean }>(
        SQL_LATEST,
        [showroomId, showroom.rows[0].email_version],
      );
      const check = rows[0];
      if (!check?.usable) return "no_code";
      if (check.code_hash !== codeHash) {
        await client.query(SQL_WRONG, [check.id]);
        return "wrong_code";
      }
      await client.query(SQL_CONFIRMED, [check.id]);
      await recordActivity(client, {
        by,
        action: "showroom.email_confirmed",
        entity: "showroom",
        entityId: showroomId,
      });
      return "confirmed";
    });
  }
}
