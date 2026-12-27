/**
 * Runs a transaction again when Postgres ended it to break a deadlock. Locks are taken in one order
 * so that this doesn't happen (docs/design-review.md, section 15); this is for the order nobody
 * thought of. Nothing of the ended transaction was kept, so `work` must be a WHOLE transaction, and
 * must do nothing outside the database.
 *
 * Bounded: after the last try the caller gets the error.
 */
import { setTimeout as wait } from "node:timers/promises";

const DEADLOCK = "40P01";
const TRIES = 3;

export const isDeadlock = (error: unknown): boolean =>
  (error as { code?: string } | null)?.code === DEADLOCK;

export async function retryDeadlock<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (!isDeadlock(error) || attempt === TRIES) throw error;
      // Not at the same moment as the other one again.
      await wait(attempt * 20 + Math.random() * 30);
    }
  }
}
