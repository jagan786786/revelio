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
  /** What Postgres shows these connections as. */
  name?: string;
  /** Upper bound on connections this process opens. */
  max?: number;
  /**
   * Called when an idle connection dies (database restart, network blip). The pool drops
   * the connection and opens a new one on the next query. Without a listener, Node treats
   * the event as an uncaught error and the process crashes.
   */
  onIdleClientError?: (error: Error) => void;
  /** Told how long each query or transaction waited for a connection. */
  onWait?: ((seconds: number) => void) | undefined;
};

/** Connections per process when DATABASE_POOL_MAX isn't set. */
export const DEFAULT_POOL_MAX = 10;

export function createPool({
  connectionString,
  max = DEFAULT_POOL_MAX,
  name = "fairquote-api",
  onIdleClientError = () => undefined,
  onWait,
}: DatabaseOptions): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // A runaway query fails instead of holding a connection forever.
    statement_timeout: 5_000,
    application_name: name,
  });
  pool.on("error", onIdleClientError);
  if (onWait) timeConnect(pool, onWait);
  return pool;
}

type ConnectCallback = Parameters<pg.Pool["connect"]>[0];

/** Every query goes through connect(), pool.query() included, so timing it times them all. */
function timeConnect(pool: pg.Pool, onWait: (seconds: number) => void): void {
  const connect = pool.connect.bind(pool) as {
    (): Promise<pg.PoolClient>;
    (callback: ConnectCallback): void;
  };
  const timed = (callback?: ConnectCallback) => {
    const start = performance.now();
    const done = () => {
      onWait((performance.now() - start) / 1_000);
    };
    if (!callback) return connect().finally(done);
    connect((...result) => {
      done();
      callback(...result);
    });
  };
  pool.connect = timed as pg.Pool["connect"];
}
