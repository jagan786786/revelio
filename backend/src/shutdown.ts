/** Ends the process in order: on a signal, and when something happened that nobody expected. */
import type { FastifyBaseLogger } from "fastify";
import { Database } from "./shared/database/database.js";

const SHUTDOWN_GRACE_MS = 10_000;

/** `close`: stop taking work and finish what is in hand. The database is disconnected after it. */
export function shutDownInOrder(log: FastifyBaseLogger, close: () => Promise<void>): void {
  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info({ signal }, "shutting down");

    // If in-flight requests don't finish in time, exit anyway so the orchestrator isn't stuck.
    const forceExit = setTimeout(() => {
      log.error("graceful shutdown timed out");
      process.exit(1);
    }, SHUTDOWN_GRACE_MS);
    forceExit.unref();

    try {
      await close();
      await Database.disconnect();
      process.exit(0);
    } catch (error) {
      log.error({ err: error }, "error during shutdown");
      process.exit(1);
    }
  }

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
  // A synchronous throw nobody caught: the process state is unknown, so don't try to finish
  // requests. Log it (otherwise Node prints a bare stack with no request context), close the
  // pool and exit non-zero; the orchestrator starts a fresh process.
  process.on("uncaughtException", (error) => {
    log.fatal({ err: error }, "uncaught exception");
    // pool.end() waits for checked-out connections; don't let a stuck query keep a broken
    // process alive.
    setTimeout(() => process.exit(1), 2_000).unref();
    void Database.disconnect().finally(() => process.exit(1));
  });
  process.on("unhandledRejection", (reason) => {
    log.fatal({ err: reason }, "unhandled promise rejection");
    void shutdown("unhandledRejection");
  });
}
