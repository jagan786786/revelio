/**
 * PLUGIN: everything every request goes through before it reaches a route: request ids,
 * security headers, CORS and the global rate limit.
 */
import { randomUUID } from "node:crypto";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
  HookHandlerDoneFunction,
} from "fastify";
import type { Config } from "../../config/env.js";
import { httpErrors } from "../errors/http-errors.js";

export type SecurityConfig = Pick<Config, "env" | "corsAllowedOrigins" | "rateLimitPerMinute">;

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Keep a caller's request id (so logs join up across services), or mint one. */
export function requestId(request: { headers: FastifyRequest["headers"] }): string {
  const incoming = request.headers["x-request-id"];
  return typeof incoming === "string" && REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF: a request that changes something must not come from another site's page.
 *
 * The main protection is that auth is a bearer token the app attaches itself; browsers never
 * add it on their own the way they add cookies, so a forged request from another site is
 * anonymous. Two more layers make that hold even if a cookie is ever added:
 * - a write carrying an Origin header must come from an allowed origin (browsers always send
 *   Origin on cross-site POSTs; servers and curl send none, and are judged by their token);
 * - writes accept JSON only. A plain HTML form or `text/plain` beacon can be sent cross-site
 *   without a CORS preflight; JSON can't, so CORS gets the final say.
 */
export function rejectForeignOrigin(allowedOrigins: readonly string[]) {
  return (request: FastifyRequest, _reply: FastifyReply, done: HookHandlerDoneFunction) => {
    const origin = request.headers.origin;
    const foreign =
      !SAFE_METHODS.has(request.method) && origin !== undefined && !allowedOrigins.includes(origin);
    done(
      foreign ? httpErrors.forbidden("This origin may not send changes to the API.") : undefined,
    );
  };
}

export async function registerSecurity(app: FastifyInstance, config: SecurityConfig) {
  app.addHook("onSend", async (request, reply) => {
    reply.header("x-request-id", request.id);
  });

  app.addHook("onRequest", rejectForeignOrigin(config.corsAllowedOrigins));
  // Fastify parses JSON and text/plain by default; drop text/plain so writes are JSON-only
  // (anything else is 415 Unsupported Media Type).
  app.removeContentTypeParser("text/plain");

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
