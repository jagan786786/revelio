/**
 * Process entry point: read config → wire dependencies (container.ts, which opens the
 * Database and Clerk singletons) → build the app (app.ts) → listen, and shut down cleanly.
 * The only file that touches process-level concerns.
 *
 * Concurrency model: one process runs all its requests on one JavaScript thread (Node's
 * event loop). While a request waits for Postgres or Clerk, others run. No request does
 * heavy CPU work (pricing is a few dozen additions), so one process uses one core well.
 * To use more cores or machines, run more processes (replicas); each gets its own
 * singletons, pool and cache, and they share only Postgres, and Redis for the request limits.
 * With BACKGROUND_JOBS=off the regular jobs are left to worker.ts. See docs/operations.md.
 */
import { buildApp } from "./app.js";
import { startBackground } from "./background.js";
import { loadConfig } from "./config/env.js";
import { createContainer } from "./container.js";
import { shutDownInOrder } from "./shutdown.js";
import { Database } from "./shared/database/database.js";
import { createLogger } from "./shared/logging/logger.js";

const config = loadConfig();

const logger = createLogger(config);

// Creates the Database and Clerk singletons, then every service from them.
const container = createContainer(config, logger);
const app = await buildApp({ config, logger, ...container });

// Attached once the logger exists. The pool already ignores these errors safely until then.
Database.instance().pool.on("error", (error) => {
  app.log.warn({ err: error }, "idle database connection failed; it will be replaced");
});

let stopBackground = () => Promise.resolve();
shutDownInOrder(app.log, async () => {
  container.alerts.stop();
  // Stop accepting connections and finish what is in hand, requests and jobs.
  await Promise.all([app.close(), stopBackground()]);
  container.closeConnections();
});

try {
  await app.listen({ host: config.host, port: config.port });
  container.alerts.start();
  if (config.backgroundJobs) stopBackground = startBackground(container, app.log);
  if (config.missingForProduction.length > 0) {
    const { missingForProduction: missing } = config;
    app.log.warn({ missing }, "ALLOW_INCOMPLETE_SETUP: not ready for real buyers");
  }
  if (config.env === "production" && !config.secondPerson) {
    app.log.warn("SECOND_PERSON is off: people can approve what they entered themselves");
  }
  if (config.email?.toShowrooms && config.emailWebhookToken === null) {
    app.log.warn("BREVO_WEBHOOK_TOKEN is not set: enquiry emails that bounce look delivered");
  }
} catch (error) {
  app.log.fatal({ err: error }, "failed to start");
  await Database.disconnect();
  process.exit(1);
}
