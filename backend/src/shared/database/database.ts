/**
 * SINGLETON: the one database connection pool for this process.
 *
 * A pool is expensive (it holds open TCP connections to Postgres) and has a hard limit on
 * connections, so the process must share one. `Database.connect()` creates it on the first
 * call and returns the same instance on every call after that; `Database.instance()` reads
 * it anywhere; `Database.disconnect()` closes it on shutdown.
 *
 *   const db = Database.connect({ connectionString });   // server.ts, once
 *   Database.instance().pool                              // anywhere after that
 *   await Database.disconnect();                          // shutdown
 *
 * One instance per PROCESS. Node runs a process's JavaScript on one thread, so there is no
 * race inside `connect()`. Several processes (pods, cluster workers) each have their own
 * instance and pool; Postgres is what they share, and the repositories handle that.
 *
 * Code that needs the database still receives the pool through its constructor (see
 * container.ts), so tests can pass a fake or a throwaway database instead.
 */
import type pg from "pg";
import { createPool, DEFAULT_POOL_MAX, type DatabaseOptions } from "./pool.js";

export class Database {
  private static current: Database | null = null;

  /** Private: the only way to get one is `connect()`, so there is never a second pool. */
  private constructor(
    readonly pool: pg.Pool,
    private readonly options: DatabaseOptions,
  ) {}

  /** Opens the pool on the first call; later calls return the same instance. */
  static connect(options: DatabaseOptions): Database {
    if (Database.current) {
      const existing = Database.current.options;
      if (
        existing.connectionString !== options.connectionString ||
        (existing.max ?? DEFAULT_POOL_MAX) !== (options.max ?? DEFAULT_POOL_MAX)
      ) {
        throw new Error("Database is already connected with different settings");
      }
      return Database.current;
    }
    Database.current = new Database(createPool(options), options);
    return Database.current;
  }

  /** The connected instance. Throws if `connect()` hasn't run yet. */
  static instance(): Database {
    if (!Database.current) throw new Error("Database.connect() has not been called");
    return Database.current;
  }

  static isConnected(): boolean {
    return Database.current !== null;
  }

  /** Closes every connection and forgets the instance, so `connect()` can open a new one. */
  static async disconnect(): Promise<void> {
    const current = Database.current;
    Database.current = null;
    await current?.pool.end();
  }

  /** Resolves when Postgres answers. Used by the readiness probe. */
  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }
}
