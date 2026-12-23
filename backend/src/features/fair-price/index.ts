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
import { defineFeature } from "../../shared/http/feature.js";
import type { Clock } from "../../shared/utils/time.js";
import { FairPriceController } from "./controllers/fair-price.controller.js";
import { RuleController } from "./controllers/rule.controller.js";
import { ruleRoutes } from "./routes/rule.routes.js";
import type { RuleService } from "./services/rule.service.js";
import { fairPriceRoutes } from "./routes/fair-price.routes.js";
import type { FairPriceService } from "./services/fair-price.service.js";
import type { PriceRecordService } from "./services/price-record.service.js";

export { CachedFairPriceRepository } from "./repositories/fair-price.cached-repository.js";
export { PostgresFairPriceRepository } from "./repositories/fair-price.pg-repository.js";
export { toFairPriceJson } from "./dto/fair-price.response.js";
export type { FairPrice } from "./models/fair-price.model.js";
export type { FairPriceRepository } from "./repositories/fair-price.repository.js";
export { PostgresPriceRecordRepository } from "./repositories/price-record.repository.js";
export { PostgresRuleRepository } from "./repositories/rule.repository.js";
export { RuleService } from "./services/rule.service.js";
export { PriceRecordService } from "./services/price-record.service.js";
export { FairPriceService } from "./services/fair-price.service.js";

export type FairPriceDependencies = {
  fairPriceService: FairPriceService;
  priceRecordService: PriceRecordService;
  ruleService: RuleService;
  /** Must be the clock the service uses; tests pass a fixed one. */
  clock?: Clock | undefined;
};

export const fairPriceFeature = defineFeature<FairPriceDependencies>({
  name: "fair-price",
  register: (app, deps) => {
    fairPriceRoutes(app, {
      controller: new FairPriceController(
        deps.fairPriceService,
        deps.priceRecordService,
        deps.clock,
      ),
      adminRateLimitPerMinute: 10,
    });
    ruleRoutes(app, new RuleController(deps.ruleService));
  },
});
