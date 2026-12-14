/**
 * Builds the Fastify app from its dependencies. Nothing here reads the environment or
 * opens connections, so tests build the real app with fakes and call it in memory.
 */
import { randomUUID } from "node:crypto";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config.js";
import type { TokenVerifier } from "./shared/http/auth.js";
import { ProblemError, sendProblem } from "./shared/http/problem.js";
import { accountRoutes } from "./features/account/routes.js";
import { fairPriceRoutes } from "./features/fair-price/routes.js";
import type { FairPriceService } from "./features/fair-price/service.js";

export type AppDependencies = {
  config: Pick<
    Config,
    "env" | "logLevel" | "corsAllowedOrigins" | "trustedProxyHops" | "rateLimitPerMinute"
  >;
  fairPriceService: FairPriceService;
  verifier: TokenVerifier | null;
  /** Resolves when the database answers; used by the readiness probe. */
  checkDatabase: () => Promise<void>;
  logger?: boolean;
  /** Must be the clock the service uses; tests pass a fixed one. */
  clock?: () => Date;
};

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const { config } = deps;

  const app = Fastify({
    logger:
      deps.logger === false
        ? false
        : {
            level: config.logLevel,
            // Never write credentials to logs.
            redact: ["req.headers.authorization", "req.headers.cookie"],
          },
    // Only believe X-Forwarded-For for as many proxies as we actually run behind;
    // otherwise any client could pick its own IP and dodge the rate limit.
    // Hop 0 is the TCP peer, hop 1 the address it forwarded, and so on.
    trustProxy:
      config.trustedProxyHops > 0
        ? (_address: string, hop: number) => hop < config.trustedProxyHops
        : false,
    // Keep a caller's request id (so logs join up across services), or mint one.
    genReqId: (request) => {
      const incoming = request.headers["x-request-id"];
      return typeof incoming === "string" && REQUEST_ID.test(incoming) ? incoming : randomUUID();
    },
    bodyLimit: 16 * 1024, // the largest real request is a few hundred bytes
    connectionTimeout: 10_000,
    requestTimeout: 15_000,
    keepAliveTimeout: 65_000, // longer than a load balancer's idle timeout (usually 60 s)
    return503OnClosing: true,
  });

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

  app.setErrorHandler((error, request, reply) => sendProblem(error, request, reply));
  app.setNotFoundHandler(
    { preHandler: app.rateLimit() }, // stop path scanning from being free
    (request, reply) =>
      sendProblem(new ProblemError(404, "route_not_found", "No such endpoint."), request, reply),
  );

  // Probes for the orchestrator. Not rate limited: the load balancer calls them constantly.
  app.get("/healthz", { config: { rateLimit: false } }, () => ({ status: "ok" }));
  app.get("/readyz", { config: { rateLimit: false } }, async (request, reply) => {
    try {
      await deps.checkDatabase();
      return { status: "ready" };
    } catch (error) {
      request.log.warn({ err: error }, "readiness check failed");
      return sendProblem(
        new ProblemError(503, "not_ready", "The database is unreachable."),
        request,
        reply,
      );
    }
  });

  accountRoutes(app, { verifier: deps.verifier, rateLimitPerMinute: 60 });

  fairPriceRoutes(app, {
    service: deps.fairPriceService,
    verifier: deps.verifier,
    adminRateLimitPerMinute: 10,
    ...(deps.clock ? { clock: deps.clock } : {}),
  });

  return app;
}
