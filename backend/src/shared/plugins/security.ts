/**
 * PLUGIN: everything every request goes through before it reaches a route: request ids,
 * security headers, CORS and the rate limits.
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
import type { FastifyRateLimitStoreCtor } from "@fastify/rate-limit";
import { httpErrors } from "../errors/http-errors.js";

export type SecurityConfig = Pick<
  Config,
  "env" | "corsAllowedOrigins" | "rateLimitPerMinute" | "rateLimitPerIpPerMinute"
>;

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Keep a caller's request id (so logs join up across services), or mint one. */
export function requestId(request: { headers: FastifyRequest["headers"] }): string {
  const incoming = request.headers["x-request-id"];
  return typeof incoming === "string" && REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * RESOURCE ISOLATION: another website can't use this API from its pages.
 *
 * Browsers label every request with where it came from (Fetch Metadata: Sec-Fetch-Site) and,
 * for cross-site fetches, the page's Origin. Using those:
 * - a request triggered by another site's page (fetch, <img>, <script>, a link, a form) is
 *   refused unless that site is on the allowed origins (CORS_ALLOWED_ORIGINS);
 * - a write carrying an Origin not on the list is refused (CSRF), even from an old browser
 *   that sends no Fetch Metadata.
 * Our own app (same-origin / same-site, or an allowed origin) and non-browser callers
 * (servers, curl, health checks: no Fetch Metadata) are unaffected; they are judged by their
 * token and the rate limits. Combined with CORS (other sites can't read responses) and CORP
 * (other sites can't embed them), our data doesn't load inside someone else's site.
 */
export function isolateFromOtherSites(allowedOrigins: readonly string[]) {
  const allowed = new Set(allowedOrigins);
  return (request: FastifyRequest, _reply: FastifyReply, done: HookHandlerDoneFunction) => {
    const origin = request.headers.origin;
    const site = request.headers["sec-fetch-site"];
    const fromAllowedOrigin = origin !== undefined && allowed.has(origin);

    if (site === "cross-site" && !fromAllowedOrigin) {
      done(httpErrors.forbidden("This API can't be used from another site."));
      return;
    }
    if (!SAFE_METHODS.has(request.method) && origin !== undefined && !fromAllowedOrigin) {
      done(httpErrors.forbidden("This origin may not send changes to the API."));
      return;
    }
    done();
  };
}

/** `limitStore`: where requests are counted. null = in this process's memory. */
export async function registerSecurity(
  app: FastifyInstance,
  config: SecurityConfig,
  limitStore: FastifyRateLimitStoreCtor | null = null,
) {
  app.addHook("onSend", async (request, reply) => {
    reply.header("x-request-id", request.id);
  });

  app.addHook("onRequest", isolateFromOtherSites(config.corsAllowedOrigins));
  // Fastify parses JSON and text/plain by default; drop text/plain so writes are JSON-only
  // (anything else is 415 Unsupported Media Type).
  app.removeContentTypeParser("text/plain");

  await app.register(helmet, {
    // A JSON API serves no HTML or scripts: forbid everything a browser could load from it.
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    // Browsers refuse to let another site embed our responses (<img>, <script>, no-cors fetch)…
    crossOriginResourcePolicy: { policy: "same-site" },
    // …or frame them, for any site including our own.
    frameguard: { action: "deny" },
    hsts: config.env === "production",
  });

  await app.register(cors, {
    origin: config.corsAllowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    // Idempotency-Key: POST /v1/enquiries needs it, and a cross-origin app must be allowed to send it.
    allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id", "Retry-After", "RateLimit-Limit", "RateLimit-Remaining"],
    credentials: false, // auth is a bearer token, never a cookie
    // The longest a browser remembers (Chrome: two hours), so it asks once per address, not each time.
    maxAge: 7200,
  });

  await registerRateLimits(app, config, limitStore);
}

/**
 * TWO LIMITS, because many people can share one IP address (Indian mobile networks put
 * thousands behind one), so an address is not a person:
 *
 * 1. Per IP, before anything else runs: high, only there to stop floods (and guessing tokens).
 * 2. Per caller, after access control has checked their sign-in: each buyer has their own
 *    allowance, so one can't use up another's. Someone not signed in is counted by IP. Limits
 *    set on a route (`config.rateLimit`) are counted per caller in the same way. The id comes
 *    from a VERIFIED token, so nobody can invent ids to get more.
 *
 * Counted in this process's memory, or together with the other processes when REDIS_URL is set
 * (shared/rate-limit).
 */
async function registerRateLimits(
  app: FastifyInstance,
  config: SecurityConfig,
  limitStore: FastifyRateLimitStoreCtor | null,
) {
  await app.register(rateLimit, {
    ...(limitStore && { store: limitStore }),
    global: true,
    max: config.rateLimitPerMinute,
    timeWindow: "1 minute",
    hook: "preHandler",
    keyGenerator: (request) =>
      request.principal ? `user:${request.principal.userId}` : `ip:${request.ip}`,
    enableDraftSpec: true, // standard RateLimit-* headers
  });

  const checkAddress = app.createRateLimit({
    max: config.rateLimitPerIpPerMinute,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
  });
  app.addHook("onRequest", async (request, reply) => {
    if (request.routeOptions.config.rateLimit === false) return; // health probes
    const result = await checkAddress(request);
    if (result.isAllowed || !result.isExceeded) return;
    reply.header("retry-after", result.ttlInSeconds);
    throw httpErrors.tooManyRequests();
  });
}
