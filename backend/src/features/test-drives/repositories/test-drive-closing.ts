/**
 * When an account is closed (the account feature's BeforeErasure port): the test drives ahead are
 * cancelled like any other, on the same transaction, so that the other side hears about it. The
 * messages hold no name.
 */
import type { PoolClient } from "pg";
import type { TestDriveChange } from "../models/test-drive.model.js";
import { announce } from "./test-drive.pg-repository.js";

const SQL_CANCEL_AS_BUYER = `
  UPDATE test_drives t SET status = 'cancelled', cancelled_by = 'buyer', version = t.version + 1,
                           updated_at = now()
    FROM test_drive_slots l
   WHERE l.id = t.slot_id AND l.starts_at > now() AND t.user_id = $1
     AND t.status = 'confirmed' AND t.deleted_at IS NULL
  RETURNING t.id, t.version`;

// First: somebody booking at this dealer is waited for, or finds it closed.
const SQL_LOCK_DEALER = `
  SELECT id FROM dealers WHERE user_id = $1 AND deleted_at IS NULL ORDER BY id FOR UPDATE`;
const SQL_CANCEL_AS_DEALER = `
  UPDATE test_drives t SET status = 'cancelled', cancelled_by = 'branch', version = t.version + 1,
                           updated_at = now(), reason = 'This dealer left FairQuote'
    FROM test_drive_slots l JOIN dealer_branches b ON b.id = l.branch_id
   WHERE l.id = t.slot_id AND l.starts_at > now() AND b.dealer_id = ANY($1::uuid[])
     AND t.status = 'confirmed' AND t.deleted_at IS NULL
  RETURNING t.id, t.version`;

export async function cancelTestDrivesOfClosedAccount(
  client: PoolClient,
  userId: string,
): Promise<void> {
  const cancel = async (sql: string, of: unknown, change: TestDriveChange) => {
    const { rows } = await client.query<{ id: string; version: number }>(sql, [of]);
    for (const { id, version } of rows) await announce(client, id, version, change);
  };
  await cancel(SQL_CANCEL_AS_BUYER, userId, "cancelled_by_buyer");
  const dealers = await client.query<{ id: string }>(SQL_LOCK_DEALER, [userId]);
  const ids = dealers.rows.map((row) => row.id);
  if (ids.length > 0) await cancel(SQL_CANCEL_AS_DEALER, ids, "cancelled_by_branch");
}
