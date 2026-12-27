/**
 * TRANSACTIONAL OUTBOX: events that must not be lost.
 *
 *   await withTransaction(pool, async (client) => {
 *     await client.query("UPDATE enquiries …");
 *     await addToOutbox(client, { kind: "enquiry.status_changed", payload: { … } });
 *   });
 *
 * The event is stored in the SAME transaction as the change, so there is never one without
 * the other. The OutboxDispatcher then delivers it, retrying until its handler succeeds.
 * Put ids in the payload, never personal data.
 */
import type { Pool, PoolClient } from "pg";
import type { JobStats } from "../monitoring/alert-monitor.js";
import type { IsoDate } from "../utils/types.js";

export type OutboxEvent = { kind: string; payload: Record<string, string | number> };

export type ClaimedEvent = { id: number; kind: string; payload: unknown; attempts: number };

/** `attempts` goes up with every claim, so together they name one. */
export type Claim = Pick<ClaimedEvent, "id" | "attempts">;

/** What the dispatcher needs from storage. */
export interface OutboxStore {
  /** Takes the next due event for this worker, or null when nothing is due. */
  claimNext(): Promise<ClaimedEvent | null>;
  /**
   * This and the next two only while the claim is the newest one: a slow worker doesn't speak for the next
   * one. False: somebody else has the event now, and finishes it.
   */
  markDelivered(event: Claim): Promise<boolean>;
  markFailed(event: Claim, reason: string): Promise<void>;
  /** Still being handled: nobody else should take it yet. */
  keep(event: Claim): Promise<void>;
}

/** After this many tries an event is left for a person to look at (about 15 hours). */
export const MAX_ATTEMPTS = 20;

// Due now, or when the day $3 begins in India if that is later.
const SQL_ADD = `
  INSERT INTO outbox_events (kind, payload, next_attempt_at, due_at)
  SELECT $1, $2::jsonb, due, due
    FROM greatest(now(), $3::date::timestamp AT TIME ZONE 'Asia/Kolkata') AS due`;

// Claiming books the retry up front (30 s, 1 min, 2 min … at most 1 hour), so if this process
// dies while delivering, the event simply becomes due again. SKIP LOCKED lets several
// processes claim at once without waiting for, or ever taking, each other's event.
const SQL_CLAIM = `
  UPDATE outbox_events
     SET attempts = attempts + 1,
         next_attempt_at = now() + least(interval '30 seconds' * power(2, attempts), interval '1 hour')
   WHERE id = (SELECT id FROM outbox_events
                WHERE delivered_at IS NULL AND next_attempt_at <= now() AND attempts < $1
                ORDER BY next_attempt_at, id
                LIMIT 1
                  FOR UPDATE SKIP LOCKED)
  RETURNING id, kind, payload, attempts`;

const THIS_CLAIM = "id = $1 AND attempts = $2 AND delivered_at IS NULL";
const SQL_DELIVERED = `
  UPDATE outbox_events SET delivered_at = now(), last_error = NULL WHERE ${THIS_CLAIM}`;

const SQL_FAILED = `UPDATE outbox_events SET last_error = left($3, 500) WHERE ${THIS_CLAIM}`;
const SQL_KEEP = `
  UPDATE outbox_events SET next_attempt_at = greatest(next_attempt_at, now() + interval '30 seconds')
   WHERE ${THIS_CLAIM}`;

const SQL_STATS = `
  SELECT count(*) FILTER (WHERE attempts >= $1)::int AS failed,
         min(due_at) FILTER (WHERE attempts < $1 AND due_at <= now()) AS "oldestDueAt"
    FROM outbox_events WHERE delivered_at IS NULL`;

/** Records an event on the caller's transaction. `notBefore`: hold it until that day in India. */
export async function addToOutbox(
  client: PoolClient,
  event: OutboxEvent,
  { notBefore = null }: { notBefore?: IsoDate | null } = {},
): Promise<void> {
  await client.query(SQL_ADD, [event.kind, JSON.stringify(event.payload), notBefore]);
}

export class PostgresOutboxStore implements OutboxStore {
  constructor(private readonly pool: Pool) {}

  async claimNext(): Promise<ClaimedEvent | null> {
    const { rows } = await this.pool.query<ClaimedEvent>(SQL_CLAIM, [MAX_ATTEMPTS]);
    return rows[0] ?? null;
  }

  /** What monitoring watches: events given up on, and since when the oldest one is due. */
  async stats(): Promise<JobStats> {
    const { rows } = await this.pool.query<JobStats>(SQL_STATS, [MAX_ATTEMPTS]);
    return rows[0] ?? { failed: 0, oldestDueAt: null };
  }

  async markDelivered({ id, attempts }: Claim): Promise<boolean> {
    return (await this.pool.query(SQL_DELIVERED, [id, attempts])).rowCount === 1;
  }

  async markFailed({ id, attempts }: Claim, reason: string): Promise<void> {
    await this.pool.query(SQL_FAILED, [id, attempts, reason]);
  }

  async keep({ id, attempts }: Claim): Promise<void> {
    await this.pool.query(SQL_KEEP, [id, attempts]);
  }
}
