/**
 * ROUTES:
 *   POST /v1/purchase-reports                      purchase-reports:own     what I paid, 10/min
 *   GET  /v1/purchase-reports                      purchase-reports:own     mine, a page at a time
 *   GET  /v1/purchase-reports/showrooms            purchase-reports:own     who sells this car
 *   POST /v1/purchase-reports/:reportId/withdraw   purchase-reports:own     take it back
 *   GET  /v1/admin/purchase-reports                purchase-reports:review  with evidence (admin network)
 *   POST /v1/admin/purchase-reports/:reportId/decision  purchase-reports:review  60/min
 */
import type { FastifyInstance } from "fastify";
import type { PurchaseReportController } from "../controllers/purchase-report.controller.js";

const OWN = { access: { permission: "purchase-reports:own" } } as const;
const REVIEWER = { access: { permission: "purchase-reports:review", network: "admin" } } as const;
const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: "1 minute" } });

export function purchaseReportRoutes(
  app: FastifyInstance,
  { controller }: { controller: PurchaseReportController },
): void {
  app.post("/v1/purchase-reports", { config: { ...OWN, ...perMinute(10) } }, controller.report);
  app.get("/v1/purchase-reports", { config: OWN }, controller.listMine);
  app.get("/v1/purchase-reports/showrooms", { config: OWN }, controller.showrooms);
  app.post(
    "/v1/purchase-reports/:reportId/withdraw",
    { config: { ...OWN, ...perMinute(20) } },
    controller.withdraw,
  );
  app.get("/v1/admin/purchase-reports", { config: REVIEWER }, controller.listAll);
  app.post(
    "/v1/admin/purchase-reports/:reportId/decision",
    { config: { ...REVIEWER, ...perMinute(60) } },
    controller.decide,
  );
}
