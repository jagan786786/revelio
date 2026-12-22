/**
 * FEATURE: price-checks. A signed-in buyer's fair-price checks, saved so the history
 * follows them to any device.
 *
 *   routes/ → controllers/ → services/ → repositories/ · dto/ · models/ · errors/
 */
import { defineFeature } from "../../shared/http/feature.js";
import { PriceCheckController } from "./controllers/price-check.controller.js";
import { priceCheckRoutes } from "./routes/price-check.routes.js";
import type { PriceCheckService } from "./services/price-check.service.js";

export { PostgresPriceCheckRepository } from "./repositories/price-check.pg-repository.js";
export { PriceCheckService } from "./services/price-check.service.js";

export type PriceCheckDependencies = { priceCheckService: PriceCheckService };

export const priceCheckFeature = defineFeature<PriceCheckDependencies>({
  name: "price-checks",
  register: (app, deps) => {
    priceCheckRoutes(app, { controller: new PriceCheckController(deps.priceCheckService) });
  },
});
