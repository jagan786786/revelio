import { defineFeature } from "../../shared/http/feature.js";
import type { Clock } from "../../shared/utils/time.js";
import { FairPriceController } from "./controllers/fair-price.controller.js";
import { fairPriceRoutes } from "./routes/fair-price.routes.js";
import type { FairPriceService } from "./services/fair-price.service.js";
export { findRuleProblems } from "./engine/rule-coverage.js";
export { calculateFairPrice } from "./engine/pricing-engine.js";
export { CachedFairPriceRepository } from "./repositories/fair-price.cached-repository.js";
export { PostgresFairPriceRepository } from "./repositories/fair-price.pg-repository.js";
export { toFairPriceJson } from "./dto/fair-price.response.js";
export type { FairPrice } from "./models/fair-price.model.js";
export type { FairPriceRepository } from "./repositories/fair-price.repository.js";
export { FairPriceService } from "./services/fair-price.service.js";

export type FairPriceDependencies = {
  fairPriceService: FairPriceService;
  clock?: Clock | undefined;
};

export const fairPriceFeature = defineFeature<FairPriceDependencies>({
  name: "fair-price",
  register(app, deps) {
    fairPriceRoutes(app, new FairPriceController(deps.fairPriceService, deps.clock));
  },
});
