/**
 * FEATURE: fair-price. Cars we can price, the fair on-road price, and admin price updates.
 *
 *   routes/        URL → controller method, guard, rate limit
 *   controllers/   read request → call service → reply
 *   dto/           request schemas (in) and response shapes (out)
 *   services/      use cases
 *   engine/        pure price calculation
 *   repositories/  storage interface and its Postgres version
 *   models/        domain types
 *   errors/        what can go wrong, with HTTP status
 *
 * Other code imports this feature only through this file.
 */
import type { TokenVerifier } from "../../shared/auth/token-verifier.js";
import { defineFeature } from "../../shared/http/feature.js";
import type { Clock } from "../../shared/utils/time.js";
import { FairPriceController } from "./controllers/fair-price.controller.js";
import { fairPriceRoutes } from "./routes/fair-price.routes.js";
import type { FairPriceService } from "./services/fair-price.service.js";

export { CachedFairPriceRepository } from "./repositories/fair-price.cached-repository.js";
export { PostgresFairPriceRepository } from "./repositories/fair-price.pg-repository.js";
export type { FairPriceRepository } from "./repositories/fair-price.repository.js";
export { FairPriceService } from "./services/fair-price.service.js";

export type FairPriceDependencies = {
  fairPriceService: FairPriceService;
  verifier: TokenVerifier | null;
  /** Must be the clock the service uses; tests pass a fixed one. */
  clock?: Clock | undefined;
};

export const fairPriceFeature = defineFeature<FairPriceDependencies>({
  name: "fair-price",
  register: (app, deps) => {
    fairPriceRoutes(app, {
      controller: new FairPriceController(deps.fairPriceService, deps.clock),
      verifier: deps.verifier,
      adminRateLimitPerMinute: 10,
    });
  },
});
