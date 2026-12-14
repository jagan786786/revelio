/**
 * Every route in the API, in one place. To find the code behind a URL, find it here,
 * then open the feature's `*.routes.ts` → `*.controller.ts` → `*.service.ts`.
 *
 *   GET  /healthz                        health      liveness
 *   GET  /readyz                         health      readiness (database answers)
 *   GET  /v1/me                          account     signed-in user
 *   GET  /v1/variants                    fair-price  cars we can price
 *   GET  /v1/fair-price                  fair-price  fair on-road breakdown
 *   POST /v1/admin/ex-showroom-prices    fair-price  admin: publish a price
 *
 * In development the server also logs this table at start-up (see server.ts).
 */
import type { FastifyInstance } from "fastify";
import type { TokenVerifier } from "./shared/auth/token-verifier.js";
import type { Clock } from "./shared/utils/time.js";
import { AccountController } from "./features/account/account.controller.js";
import { accountRoutes } from "./features/account/account.routes.js";
import { FairPriceController } from "./features/fair-price/fair-price.controller.js";
import { fairPriceRoutes } from "./features/fair-price/fair-price.routes.js";
import type { FairPriceService } from "./features/fair-price/fair-price.service.js";
import { HealthController } from "./features/health/health.controller.js";
import { healthRoutes } from "./features/health/health.routes.js";

/** The services and helpers controllers need. Built by container.ts, or by tests. */
export type RouteDependencies = {
  fairPriceService: FairPriceService;
  verifier: TokenVerifier | null;
  /** Resolves when the database answers; used by the readiness probe. */
  checkDatabase: () => Promise<void>;
  /** Must be the clock the services use; tests pass a fixed one. */
  clock?: Clock;
};

export function registerRoutes(app: FastifyInstance, deps: RouteDependencies): void {
  healthRoutes(app, new HealthController(deps.checkDatabase));

  accountRoutes(app, {
    controller: new AccountController(),
    verifier: deps.verifier,
    rateLimitPerMinute: 60,
  });

  fairPriceRoutes(app, {
    controller: new FairPriceController(deps.fairPriceService, deps.clock),
    verifier: deps.verifier,
    adminRateLimitPerMinute: 10,
  });
}
