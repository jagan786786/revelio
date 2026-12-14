/**
 * PLUGIN: everything every request goes through before it reaches a route: request ids,
 * security headers, CORS and the global rate limit.
 */
import { randomUUID } from "node:crypto";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Config } from "../../config/env.js";

export type SecurityConfig = Pick<Config, "env" | "corsAllowedOrigins" | "rateLimitPerMinute">;

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Keep a caller's request id (so logs join up across services), or mint one. */
export function requestId(request: { headers: FastifyRequest["headers"] }): string {
  const incoming = request.headers["x-request-id"];
  return typeof incoming === "string" && REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

export async function registerSecurity(app: FastifyInstance, config: SecurityConfig) {
  app.addHook("onSend", async (request, reply) => {
    reply.header("x-request-id", request.id);
  });

  await app.register(helmet, {
    // A JSON API serves no HTML or scripts: forbid everything a browser could load from it.
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: "same-site" },
    hsts: config.env === "production",
  });

  await app.register(cors, {
    origin: config.corsAllowedOrigins,
    methods: ["GET", "POST"],
    allowedHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id", "Retry-After", "RateLimit-Limit", "RateLimit-Remaining"],
    credentials: false, // auth is a bearer token, never a cookie
    maxAge: 600,
  });

  // In-memory and per instance. With more than one instance, move the store to Redis
  // (the plugin's `redis` option) so the limit is shared.
  await app.register(rateLimit, {
    global: true,
    max: config.rateLimitPerMinute,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
    enableDraftSpec: true, // standard RateLimit-* headers
  });
}
