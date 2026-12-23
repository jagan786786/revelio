/**
 * Data retention: a closed enquiry keeps the buyer's name, number and message only as long as
 * the owner decided (ENQUIRY_KEEP_DAYS). After that they are blanked, with the notes about the
 * buyer, the same way as when an account is closed. The row stays, without the person.
 */
import type { Pool } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";

const SQL_BLANK_OLD = `
  UPDATE enquiries SET deleted_at = now(), buyer_name = NULL, phone = NULL, message = NULL
   WHERE status = 'closed' AND deleted_at IS NULL
     AND coalesce(status_changed_at, created_at) < now() - make_interval(days => $1)
  RETURNING id`;

const SQL_BLANK_NOTES = `
  UPDATE enquiry_notes SET deleted_at = now(), body = NULL
   WHERE enquiry_id = ANY($1::uuid[]) AND deleted_at IS NULL`;

/** Safe to run any number of times, from any number of processes. Returns how many. */
export function blankOldEnquiries(pool: Pool, keepDays: number): Promise<number> {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query<{ id: string }>(SQL_BLANK_OLD, [keepDays]);
    if (rows.length > 0) await client.query(SQL_BLANK_NOTES, [rows.map((row) => row.id)]);
    return rows.length;
  });
}
