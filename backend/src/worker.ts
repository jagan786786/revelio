/**
 * Process entry point for the background work alone (background.ts), so that a long job never takes
 * a database connection or time from a buyer's request. Run it next to APIs that have
 * BACKGROUND_JOBS=off; it always does the work itself. On its port it answers /healthz, /readyz and
 * /metrics, and nothing else. /readyz fails when delivery hangs: restart it then.
 */
import { buildWorkerApp } from "./app.js";
import { SILENT_MS, startBackground } from "./background.js";
import { loadConfig } from "./config/env.js";
import { createContainer } from "./container.js";
import { Database } from "./shared/database/database.js";
import { createLogger } from "./shared/logging/logger.js";
import { shutDownInOrder } from "./shutdown.js";

/** No API tells it of a new event, so it looks for one often. An index answers when there is none. */
const POLL_MS = 2_000;

const config = { ...loadConfig(), backgroundJobs: true, redisUrl: null };
const logger = createLogger(config);
const container = createContainer(config, logger, { name: "fairquote-worker", pollMs: POLL_MS });
const app = await buildWorkerApp({
  ...{ config, logger, ...container },
  isWorking: () => container.outbox.isMoving(SILENT_MS),
});
Database.instance().pool.on("error", (error) => {
  app.log.warn({ err: error }, "idle database connection failed; it will be replaced");
});

let stopBackground = () => Promise.resolve();
shutDownInOrder(app.log, async () => {
  await stopBackground();
  container.alerts.stop();
  await app.close();
});

try {
  await app.listen({ host: config.host, port: config.port });
  container.alerts.start();
  stopBackground = startBackground(container, app.log);
} catch (error) {
  app.log.fatal({ err: error }, "failed to start");
  await Database.disconnect();
  process.exit(1);
}
