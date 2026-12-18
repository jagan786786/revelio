/**
 * The process's one logger (pino, which Fastify uses too). Created once in server.ts and
 * shared by Fastify and anything the container builds, so level and redaction are set in
 * one place.
 */
import { pino, type Logger } from "pino";
import type { Config } from "../../config/env.js";

/** Never written to logs: credentials. Personal data is kept out by not logging it at all. */
export const REDACTED_PATHS = ["req.headers.authorization", "req.headers.cookie"];

export function createLogger(config: Pick<Config, "logLevel">): Logger {
  return pino({ level: config.logLevel, redact: REDACTED_PATHS });
}

/** What application code may log with: structured fields plus a message. */
export type AppLogger = Pick<Logger, "info" | "warn" | "error">;
