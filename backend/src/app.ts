/**
 * Builds the Fastify app: server settings → plugins (security, errors) → routes.
 * Nothing here reads the environment or opens connections, so tests build the real app
 * with fakes and call it in memory.
 */
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import { LOG_OPTIONS } from "./shared/logging/logger.js";
import type { Config } from "./config/env.js";
import { watchRequests } from "./shared/monitoring/watch-requests.js";
import { registerRoutes, type RouteDependencies } from "./routes.js";
import { registerErrorHandling } from "./shared/plugins/error-handler.js";
import { registerSecurity, requestId } from "./shared/plugins/security.js";
import { registerAccessControl, type ClosedAccounts } from "./shared/security/access-control.js";
import type { TokenVerifier } from "./shared/auth/token-verifier.js";

export type AppDependencies = RouteDependencies & {
  /** Checks session tokens for routes that need a permission; null when Clerk isn't set up. */
  verifier: TokenVerifier | null;
  /** Rejects sign-in tokens of closed accounts (a token stays valid for up to a minute). */
  closedAccounts: ClosedAccounts | null;
  config: Pick<
    Config,
    | "env"
    | "logLevel"
    | "corsAllowedOrigins"
    | "trustedProxyHops"
    | "rateLimitPerMinute"
    | "rateLimitPerIpPerMinute"
    | "adminAllowedCidrs"
  >;
  /** false: no logging (tests). A logger: use that one (server.ts shares one process logger). */
  logger?: boolean | FastifyBaseLogger;
};

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const { config } = deps;

  const logging =
    deps.logger === false
      ? { logger: false as const }
      : typeof deps.logger === "object"
        ? { loggerInstance: deps.logger }
        : { logger: { level: config.logLevel, ...LOG_OPTIONS } };

  const app = Fastify({
    ...logging,
    // Only believe X-Forwarded-For for as many proxies as we actually run behind;
    // otherwise any client could pick its own IP and dodge the rate limit.
    // Hop 0 is the TCP peer, hop 1 the address it forwarded, and so on.
    trustProxy:
      config.trustedProxyHops > 0
        ? (_address: string, hop: number) => hop < config.trustedProxyHops
        : false,
    genReqId: requestId,
    bodyLimit: 16 * 1024, // the largest real request is a few hundred bytes
    connectionTimeout: 10_000,
    requestTimeout: 15_000,
    keepAliveTimeout: 65_000, // longer than a load balancer's idle timeout (usually 60 s)
    return503OnClosing: true,
  });

  watchRequests(app, deps.metricsSource.metrics);
  await registerSecurity(app, config);
  registerErrorHandling(app);
  // Before the routes: it checks each route declares an access policy as it is added.
  registerAccessControl(app, {
    verifier: deps.verifier,
    adminNetworks: config.adminAllowedCidrs,
    closedAccounts: deps.closedAccounts,
  });
  registerRoutes(app, deps);

  return app;
}
