/**
 * Data retention: a test drive that is over keeps the buyer's name and number only as long as a closed
 * enquiry does (ENQUIRY_KEEP_DAYS). The row stays, without the person.
 */
import type { Pool } from "pg";

const SQL_BLANK_OLD = `
  UPDATE test_drives t SET deleted_at = now(), buyer_name = NULL, phone = NULL
    FROM test_drive_slots l
   WHERE l.id = t.slot_id AND t.deleted_at IS NULL
     AND l.ends_at < now() - make_interval(days => $1)`;

/** Safe to run any number of times, from any number of processes. Returns how many. */
export async function blankOldTestDrives(pool: Pool, keepDays: number): Promise<number> {
  return (await pool.query(SQL_BLANK_OLD, [keepDays])).rowCount ?? 0;
}
