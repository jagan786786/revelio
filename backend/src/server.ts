/**
 * Process entry point: read config → wire dependencies (container.ts, which opens the
 * Database and Clerk singletons) → build the app (app.ts) → listen, and shut down cleanly.
 * The only file that touches process-level concerns.
 *
 * Concurrency model: one process runs all its requests on one JavaScript thread (Node's
 * event loop). While a request waits for Postgres or Clerk, others run. No request does
 * heavy CPU work (pricing is a few dozen additions), so one process uses one core well.
 * To use more cores or machines, run more processes (replicas); each gets its own
 * singletons, pool and cache, and they share only Postgres. See docs/design-review.md.
 */
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createContainer } from "./container.js";
import { Database } from "./shared/database/database.js";
import { createLogger } from "./shared/logging/logger.js";

const SHUTDOWN_GRACE_MS = 10_000;
const SETTLE_ROLES_MS = 5 * 60 * 1_000;
const CHECK_PRICES_MS = 10 * 60 * 1_000;
const COMPARE_MARKET_MS = 30 * 60 * 1_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

const config = loadConfig();

const logger = createLogger(config);

// Creates the Database and Clerk singletons, then every service from them.
const {
  outbox,
  alerts,
  blankOldEnquiries,
  finishClosedAccounts,
  reconcileMarket,
  lookAtUncheckedPrices,
  settleRoleChanges,
  ...dependencies
} = createContainer(config, logger);
const app = await buildApp({ config, logger, ...dependencies });

// Attached once the logger exists. The pool already ignores these errors safely until then.
Database.instance().pool.on("error", (error) => {
  app.log.warn({ err: error }, "idle database connection failed; it will be replaced");
});

async function applyRetention(): Promise<void> {
  try {
    const blanked = await blankOldEnquiries();
    if (blanked > 0) app.log.info({ blanked }, "blanked buyers' details in old enquiries");
  } catch (error) {
    app.log.error({ err: error }, "blanking old enquiries failed; it runs again tomorrow");
  }
}

async function finishClosing(): Promise<void> {
  try {
    const finished = await finishClosedAccounts();
    if (finished > 0) app.log.info({ finished }, "finished closing accounts for an older API");
  } catch (error) {
    app.log.error({ err: error }, "finishing closed accounts failed; it runs again tomorrow");
  }
}

let checkingPrices = false;
/** Cheap when there is nothing left to do; after midnight in India there is. */
async function checkPrices(): Promise<void> {
  if (checkingPrices) return;
  checkingPrices = true;
  try {
    const checked = await lookAtUncheckedPrices();
    if (checked > 0) app.log.info({ checked }, "looked at the prices of shortlisted cars");
  } catch (error) {
    app.log.warn({ err: error }, "looking at shortlisted cars failed; it runs again soon");
  } finally {
    checkingPrices = false;
  }
}

let comparingMarket = false;
/** Asked often, does its work once a day in one process. The first time it takes in every quote. */
async function compareMarket(): Promise<void> {
  if (comparingMarket) return;
  comparingMarket = true;
  try {
    const found = await reconcileMarket();
    if (found) app.log.info(found, "compared the market figures with their sources");
  } catch (error) {
    app.log.warn({ err: error }, "comparing the market figures failed; it runs again soon");
  } finally {
    comparingMarket = false;
  }
}

async function settleRoles(): Promise<void> {
  try {
    await settleRoleChanges();
  } catch (error) {
    app.log.warn({ err: error }, "settling interrupted role changes failed; it runs again soon");
  }
}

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
    alerts.stop();
    await outbox.stop(); // finish the event in hand; the rest are stored for the next start
    await Database.disconnect();
    process.exit(0);
  } catch (error) {
    app.log.error({ err: error }, "error during shutdown");
    process.exit(1);
  }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
// A synchronous throw nobody caught: the process state is unknown, so don't try to finish
// requests. Log it (otherwise Node prints a bare stack with no request context), close the
// pool and exit non-zero; the orchestrator starts a fresh process.
process.on("uncaughtException", (error) => {
  app.log.fatal({ err: error }, "uncaught exception");
  // pool.end() waits for checked-out connections; don't let a stuck query keep a broken
  // process alive.
  setTimeout(() => process.exit(1), 2_000).unref();
  void Database.disconnect().finally(() => process.exit(1));
});
process.on("unhandledRejection", (reason) => {
  app.log.fatal({ err: reason }, "unhandled promise rejection");
  void shutdown("unhandledRejection");
});

try {
  await app.listen({ host: config.host, port: config.port });
  outbox.start();
  alerts.start();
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
  void settleRoles();
  setInterval(() => void settleRoles(), SETTLE_ROLES_MS).unref();
  void checkPrices();
  setInterval(() => void checkPrices(), CHECK_PRICES_MS).unref();
  void compareMarket();
  setInterval(() => void compareMarket(), COMPARE_MARKET_MS).unref();
  void applyRetention();
  setInterval(() => void applyRetention(), DAY_MS).unref();
  void finishClosing();
  setInterval(() => void finishClosing(), DAY_MS).unref();
} catch (error) {
  app.log.fatal({ err: error }, "failed to start");
  await Database.disconnect();
  process.exit(1);
}
