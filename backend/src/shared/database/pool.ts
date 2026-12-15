import pg from "pg";

// Return Postgres bigint (int8) as a JS number instead of a string. Safe here because every
// bigint column holds paise or ids that stay far below Number.MAX_SAFE_INTEGER (₹90 lakh
// crore); money.paise() still rejects anything that isn't a safe integer.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

// Return `date` columns as "YYYY-MM-DD" strings. The default parses them into a JS Date at
// local midnight, which silently shifts the day when the server's time zone isn't UTC.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export type DatabaseOptions = {
  connectionString: string;
  /** Upper bound on connections this process opens. */
  max?: number;
  /**
   * Called when an idle connection dies (database restart, network blip). The pool drops
   * the connection and opens a new one on the next query. Without a listener, Node treats
   * the event as an uncaught error and the process crashes.
   */
  onIdleClientError?: (error: Error) => void;
};

/** Connections per process when DATABASE_POOL_MAX isn't set. */
export const DEFAULT_POOL_MAX = 10;

export function createPool({
  connectionString,
  max = DEFAULT_POOL_MAX,
  onIdleClientError = () => undefined,
}: DatabaseOptions): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // A runaway query fails instead of holding a connection forever.
    statement_timeout: 5_000,
    application_name: "fairquote-api",
  });
  pool.on("error", onIdleClientError);
  return pool;
}
