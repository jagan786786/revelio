/**
 * FEATURE: purchase-reports. What a buyer paid in the end, with their consent and the invoice. It
 * counts in the market figures once a reviewer approves it, and until the buyer takes it back.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { PurchaseReportController } from "./controllers/purchase-report.controller.js";
import { purchaseReportRoutes } from "./routes/purchase-report.routes.js";
import type { PurchaseReportService } from "./services/purchase-report.service.js";

export { purchaseMarketSource } from "./repositories/purchase-market-source.js";
export {
  PostgresPurchaseReportRepository,
  withdrawPurchasesOfClosedAccount,
  type ForgetPurchases,
} from "./repositories/purchase-report.pg-repository.js";
export { PurchaseReportService } from "./services/purchase-report.service.js";

export type PurchaseReportDependencies = { purchaseReportService: PurchaseReportService };

export const purchaseReportFeature = defineFeature<PurchaseReportDependencies>({
  name: "purchase-reports",
  register: (app, { purchaseReportService }) => {
    purchaseReportRoutes(app, { controller: new PurchaseReportController(purchaseReportService) });
  },
});
