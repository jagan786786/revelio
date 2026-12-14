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
 * Code that needs the database still receives the pool through its constructor (see
 * container.ts), so tests can pass a fake or a throwaway database instead.
 */
import type pg from "pg";
import { createPool, type DatabaseOptions } from "./pool.js";

export class Database {
  private static current: Database | null = null;

  /** Private: the only way to get one is `connect()`, so there is never a second pool. */
  private constructor(
    readonly pool: pg.Pool,
    private readonly connectionString: string,
  ) {}

  /** Opens the pool on the first call; later calls return the same instance. */
  static connect(options: DatabaseOptions): Database {
    if (Database.current) {
      if (Database.current.connectionString !== options.connectionString) {
        throw new Error("Database is already connected to a different URL");
      }
      return Database.current;
    }
    Database.current = new Database(createPool(options), options.connectionString);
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
