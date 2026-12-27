/**
 * REPOSITORY (Postgres): the background work's sign of life. Whoever does the work writes here when it got
 * done; every process can tell from it that nobody does any more, also when that process is gone.
 */
import type { Pool } from "pg";

/** The one that must always be there: without it nothing is delivered. */
export const DELIVERY = "deliver stored events";

const SQL_SUCCEEDED = `
  INSERT INTO background_jobs (name, every_seconds, succeeded_at) VALUES ($1, $2, now())
  ON CONFLICT (name) DO UPDATE SET every_seconds = EXCLUDED.every_seconds, succeeded_at = now()`;
const SQL_FAILED = `
  INSERT INTO background_jobs (name, every_seconds, failed_at) VALUES ($1, $2, now())
  ON CONFLICT (name) DO UPDATE SET every_seconds = EXCLUDED.every_seconds, failed_at = now()`;
// Three turns missed, and two minutes for a restart.
const SQL_LATE = `
  SELECT name FROM background_jobs
   WHERE coalesce(succeeded_at, first_seen_at)
         < now() - make_interval(secs => 3 * every_seconds) - interval '2 minutes'
  UNION SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM background_jobs WHERE name = $1)
  ORDER BY name`;

export class JobLog {
  constructor(private readonly pool: Pick<Pool, "query">) {}

  async succeeded(name: string, everyMs: number): Promise<void> {
    await this.pool.query(SQL_SUCCEEDED, [name, Math.ceil(everyMs / 1_000)]);
  }

  async failed(name: string, everyMs: number): Promise<void> {
    await this.pool.query(SQL_FAILED, [name, Math.ceil(everyMs / 1_000)]);
  }

  /** What nobody has got done for much longer than planned. */
  async late(): Promise<string[]> {
    return (await this.pool.query<{ name: string }>(SQL_LATE, [DELIVERY])).rows.map((r) => r.name);
  }
}
