/**
 * UNIT OF WORK: run several queries as one all-or-nothing transaction on one connection.
 *
 *   await withTransaction(pool, async (client) => {
 *     await client.query("UPDATE …");
 *     await client.query("INSERT …");
 *   });
 *
 * COMMIT if `work` resolves (and `keep`, when given, accepts its result), ROLLBACK if it throws, and the connection always goes back to
 * the pool. One rule matters for a pool shared by many concurrent requests: if ROLLBACK
 * itself fails (the connection broke mid-transaction), the connection is destroyed rather
 * than returned. Returned, the next request could borrow a dead connection or one still
 * inside the failed transaction. The caller always gets the ORIGINAL error.
 */
import type { Pool, PoolClient } from "pg";

/**
 * Whether to commit this result. For work that reports a refusal as a value ("already exists")
 * instead of throwing: return false and everything it wrote on the way is rolled back.
 */
export type KeepResult<T> = (result: T) => boolean;

/** Connections a failed ROLLBACK left unusable. Weak: they vanish with the client. */
const broken = new WeakSet<PoolClient>();

export async function withTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
  keep?: KeepResult<T>,
): Promise<T> {
  const client = await pool.connect();
  return runInTransaction(client, work, keep);
}

/** As `withTransaction`, on a connection the caller already holds (and releases). */
export async function inTransaction<T>(
  client: PoolClient,
  work: (client: PoolClient) => Promise<T>,
  keep: KeepResult<T> = () => true,
): Promise<T> {
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query(keep(result) ? "COMMIT" : "ROLLBACK");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {
      // The connection is broken; it must not be reused. Surface the original error.
      broken.add(client);
    });
    throw error;
  }
}

async function runInTransaction<T>(
  client: PoolClient,
  work: (client: PoolClient) => Promise<T>,
  keep?: KeepResult<T>,
): Promise<T> {
  try {
    return await inTransaction(client, work, keep);
  } finally {
    releaseClient(client);
  }
}

/**
 * Returns the connection to the pool, or destroys it if a transaction left it broken or the
 * caller says it is unusable (`reason`). Use this instead of `client.release()` for any
 * connection that went through `inTransaction`.
 */
export function releaseClient(client: PoolClient, reason?: Error): void {
  const destroy =
    reason ??
    (broken.has(client) ? new Error("connection left unusable by a failed ROLLBACK") : undefined);
  client.release(destroy);
}
