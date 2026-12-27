/**
 * When an account is closed (the account feature's BeforeErasure port): the test drives ahead are
 * cancelled like any other, on the same transaction, so that the other side hears about it. The
 * messages hold no name.
 *
 * Everything is locked first, in the order everyone else uses: dealers, then bookings by id. A buyer
 * moving a booking, or a branch cancelling one, then waits for this or is waited for.
 */
import type { PoolClient } from "pg";
import { announce } from "./test-drive.pg-repository.js";

// Somebody booking at this dealer is waited for, or finds it closed.
const SQL_LOCK_DEALERS = `
  SELECT id FROM dealers WHERE user_id = $1 AND deleted_at IS NULL ORDER BY id FOR UPDATE`;
// Theirs as a buyer, and everyone's at their own dealership. The status is read again below: one that
// waited for a booking may still see it as it was.
const SQL_LOCK_BOOKINGS = `
  SELECT t.id FROM test_drives t
    JOIN test_drive_slots l ON l.id = t.slot_id
    JOIN dealer_branches b ON b.id = l.branch_id
   WHERE (t.user_id = $1 OR b.dealer_id = ANY($2::uuid[]))
     AND t.status = 'confirmed' AND t.deleted_at IS NULL
   ORDER BY t.id FOR UPDATE OF t`;
const SQL_CANCEL = `
  UPDATE test_drives t
     SET status = 'cancelled', version = t.version + 1, updated_at = now(),
         cancelled_by = CASE WHEN t.user_id = $1 THEN 'buyer' ELSE 'branch' END,
         reason = CASE WHEN t.user_id = $1 THEN t.reason ELSE 'This dealer left FairQuote' END
    FROM test_drive_slots l
   WHERE l.id = t.slot_id AND l.starts_at > now() AND t.id = ANY($2::uuid[])
     AND t.status = 'confirmed' AND t.deleted_at IS NULL
  RETURNING t.id, t.version, t.cancelled_by AS "by"`;

export async function cancelTestDrivesOfClosedAccount(
  client: PoolClient,
  userId: string,
): Promise<void> {
  const idsOf = async (sql: string, values: unknown[]) =>
    (await client.query<{ id: string }>(sql, values)).rows.map((row) => row.id);
  const dealers = await idsOf(SQL_LOCK_DEALERS, [userId]);
  const bookings = await idsOf(SQL_LOCK_BOOKINGS, [userId, dealers]);
  if (bookings.length === 0) return;
  const { rows } = await client.query<{ id: string; version: number; by: "buyer" | "branch" }>(
    SQL_CANCEL,
    [userId, bookings],
  );
  for (const { id, version, by } of rows) {
    await announce(client, id, version, `cancelled_by_${by}`);
  }
}
