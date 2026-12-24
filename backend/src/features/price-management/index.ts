import { defineFeature } from "../../shared/http/feature.js";
import { PriceController } from "./controllers/price.controller.js";
import { priceRoutes } from "./routes/price.routes.js";
import type { PriceRecordService } from "./services/price-record.service.js";
import type { PublishPrice } from "./services/publish-price.use-case.js";
export { PostgresPriceRecordRepository } from "./repositories/price-record.pg-repository.js";
export { PriceRecordService } from "./services/price-record.service.js";
export { PublishPrice } from "./services/publish-price.use-case.js";

export type PriceManagementDependencies = {
  priceRecordService: PriceRecordService;
  publishPrice: PublishPrice;
};

export const priceManagementFeature = defineFeature<PriceManagementDependencies>({
  name: "price-management",
  register(app, deps) {
    priceRoutes(app, {
      controller: new PriceController(deps.publishPrice, deps.priceRecordService),
      adminRateLimitPerMinute: 10,
    });
  },
});
