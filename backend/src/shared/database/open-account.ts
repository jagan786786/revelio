/**
 * Saving something that belongs to a person, safely against that person closing their account.
 *
 * Access control refuses a closed account's requests, but one that passed the check a moment
 * earlier may still be on its way to the database. So every write of personal data, and closing
 * itself, starts by locking the person's `accounts` row: a write either commits before the
 * account is closed (and is swept with the rest) or finds it closed and saves nothing.
 *
 * Writers share the lock, so one person's requests don't wait for each other.
 */
import type { Pool, PoolClient } from "pg";
import { ProblemError } from "../errors/problem.js";
import { withTransaction } from "./transaction.js";

// Rows are made on first use; ON CONFLICT also waits for a closing that hasn't committed.
const SQL_ENSURE = `
  INSERT INTO accounts (user_id) SELECT unnest($1::text[]) ORDER BY 1 ON CONFLICT DO NOTHING`;
// Always in the same order, so two writers for many people can't deadlock.
const SQL_LOCK_OPEN = `
  SELECT user_id FROM accounts WHERE user_id = ANY($1::text[]) AND deleted_at IS NULL
   ORDER BY user_id FOR SHARE`;

export class AccountClosedError extends ProblemError {
  constructor() {
    super(403, "account_closed", "This account is closed.");
  }
}

/** Locks these people's accounts for the rest of the transaction; returns the open ones. */
export async function lockOpenAccounts(client: PoolClient, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return [];
  await client.query(SQL_ENSURE, [userIds]);
  const { rows } = await client.query<{ user_id: string }>(SQL_LOCK_OPEN, [userIds]);
  return rows.map((row) => row.user_id);
}

/** Runs `work` in a transaction for an open account; throws AccountClosedError for a closed one. */
export function withOpenAccount<T>(
  pool: Pool,
  userId: string,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  return withTransaction(pool, async (client) => {
    const open = await lockOpenAccounts(client, [userId]);
    if (open.length === 0) throw new AccountClosedError();
    return work(client);
  });
}
