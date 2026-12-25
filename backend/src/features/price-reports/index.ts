/** FEATURE: price-reports. Buyers report a wrong amount; staff answer. */
import { defineFeature } from "../../shared/http/feature.js";
import { PriceReportController } from "./controllers/price-report.controller.js";
import { priceReportRoutes } from "./routes/price-report.routes.js";
import type { PriceReportService } from "./services/price-report.service.js";

export { reportChangedEvent } from "./dto/price-report.request.js";
export { PRICE_REPORT_CHANGED } from "./models/price-report.model.js";
export { PostgresPriceReportRepository } from "./repositories/price-report.pg-repository.js";
export { PriceReportService } from "./services/price-report.service.js";

export type PriceReportDependencies = { priceReportService: PriceReportService };

export const priceReportFeature = defineFeature<PriceReportDependencies>({
  name: "price-reports",
  register: (app, { priceReportService }) => {
    priceReportRoutes(app, { controller: new PriceReportController(priceReportService) });
  },
});
