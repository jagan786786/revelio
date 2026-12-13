/**
 * Process entry point: read config, open the pool, build the app, listen, and shut down
 * cleanly. The only file that touches process-level concerns.
 */
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPool } from "./shared/db/pool.js";
import { ClerkTokenVerifier } from "./shared/http/auth.js";
import { PostgresFairPriceRepository } from "./features/fair-price/postgres-repository.js";
import { FairPriceService } from "./features/fair-price/service.js";

const SHUTDOWN_GRACE_MS = 10_000;

const config = loadConfig();

const pool = createPool({ connectionString: config.databaseUrl });

const app = await buildApp({
  config,
  fairPriceService: new FairPriceService(new PostgresFairPriceRepository(pool)),
  verifier: config.clerk ? new ClerkTokenVerifier(config.clerk) : null,
  checkDatabase: async () => {
    await pool.query("SELECT 1");
  },
});

// Attached once the logger exists. The pool already ignores these errors safely until then.
pool.on("error", (error) => {
  app.log.warn({ err: error }, "idle database connection failed; it will be replaced");
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, "shutting down");

  // If in-flight requests don't finish in time, exit anyway so the orchestrator isn't stuck.
  const forceExit = setTimeout(() => {
    app.log.error("graceful shutdown timed out");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);
  forceExit.unref();

  try {
    await app.close(); // stop accepting connections, finish in-flight requests
    await pool.end();
    process.exit(0);
  } catch (error) {
    app.log.error({ err: error }, "error during shutdown");
    process.exit(1);
  }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  app.log.fatal({ err: reason }, "unhandled promise rejection");
  void shutdown("unhandledRejection");
});

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.fatal({ err: error }, "failed to start");
  await pool.end();
  process.exit(1);
}
