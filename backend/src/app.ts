/**
 * Builds the Fastify app: server settings → plugins (security, errors) → routes.
 * Nothing here reads the environment or opens connections, so tests build the real app
 * with fakes and call it in memory.
 */
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config/env.js";
import { registerRoutes, type RouteDependencies } from "./routes.js";
import { registerErrorHandling } from "./shared/plugins/error-handler.js";
import { registerSecurity, requestId } from "./shared/plugins/security.js";

export type AppDependencies = RouteDependencies & {
  config: Pick<
    Config,
    "env" | "logLevel" | "corsAllowedOrigins" | "trustedProxyHops" | "rateLimitPerMinute"
  >;
  logger?: boolean;
};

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
    genReqId: requestId,
    bodyLimit: 16 * 1024, // the largest real request is a few hundred bytes
    connectionTimeout: 10_000,
    requestTimeout: 15_000,
    keepAliveTimeout: 65_000, // longer than a load balancer's idle timeout (usually 60 s)
    return503OnClosing: true,
  });

  await registerSecurity(app, config);
  registerErrorHandling(app);
  registerRoutes(app, deps);

  return app;
}
