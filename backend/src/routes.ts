/**
 * Every route in the API, in one place. To find the code behind a URL, find it here,
 * then open that feature's folder: routes/ → controllers/ → services/ → repositories/.
 *
 *   GET  /healthz                        health      liveness
 *   GET  /readyz                         health      readiness (database answers)
 *   GET  /v1/me                          account     signed-in user
 *   GET  /v1/variants                    fair-price  cars we can price
 *   GET  /v1/fair-price                  fair-price  fair on-road breakdown
 *   POST /v1/admin/ex-showroom-prices    fair-price  admin: publish a price
 *   POST /v1/quote-audits                quote-audit check a dealer quote line by line
 *
 * In development the server also logs this table at start-up (see server.ts).
 */
import type { FastifyInstance } from "fastify";
import { accountFeature, type AccountDependencies } from "./features/account/index.js";
import { fairPriceFeature, type FairPriceDependencies } from "./features/fair-price/index.js";
import { healthFeature, type HealthDependencies } from "./features/health/index.js";
import { quoteAuditFeature, type QuoteAuditDependencies } from "./features/quote-audit/index.js";

/** Everything the features need. Built by container.ts, or by tests with fakes. */
export type RouteDependencies = HealthDependencies &
  AccountDependencies &
  FairPriceDependencies &
  QuoteAuditDependencies;

/** Every feature, in the order its routes are mounted. A new feature is one line here. */
const features = [healthFeature, accountFeature, fairPriceFeature, quoteAuditFeature];

export function registerRoutes(app: FastifyInstance, deps: RouteDependencies): void {
  for (const feature of features) feature.register(app, deps);
}
