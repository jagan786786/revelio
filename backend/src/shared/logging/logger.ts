/**
 * The process's one logger (pino, which Fastify uses too). Created once in server.ts and
 * shared by Fastify and anything the container builds, so level and redaction are set in
 * one place.
 */
import { pino, type DestinationStream, type Logger } from "pino";
import type { Config } from "../../config/env.js";

/** Shared by every logger, so credentials and personal data stay out wherever a line is written. */
export const LOG_OPTIONS = {
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    // Postgres quotes the refused row here, with a buyer's name and number in it.
    "err.detail",
    "err.where",
  ],
  serializers: {
    // The path without its query: staff search enquiries by name and number.
    req: ({ method, url, ip }: { method: string; url: string; ip: string }) => ({
      method,
      url: url.split("?")[0],
      remoteAddress: ip,
    }),
  },
};

/** `destination`: somewhere other than stdout (tests read it). */
export function createLogger(
  config: Pick<Config, "logLevel">,
  destination?: DestinationStream,
): Logger {
  const options = { level: config.logLevel, ...LOG_OPTIONS };
  return destination ? pino(options, destination) : pino(options);
}

/** What application code may log with: structured fields plus a message. */
export type AppLogger = Pick<Logger, "info" | "warn" | "error">;
