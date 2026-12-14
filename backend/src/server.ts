/**
 * Process entry point: read config → open the pool → wire dependencies (container.ts) →
 * build the app (app.ts) → listen, and shut down cleanly. The only file that touches
 * process-level concerns.
 */
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createContainer } from "./container.js";
import { createPool } from "./shared/database/pool.js";

const SHUTDOWN_GRACE_MS = 10_000;

const config = loadConfig();

const pool = createPool({ connectionString: config.databaseUrl });

const app = await buildApp({ config, ...createContainer(config, pool) });

if (config.env === "development") {
  await app.ready();
  app.log.info(`routes:\n${app.printRoutes({ commonPrefix: false })}`);
}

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
