/**
 * ROUTES:
 *   POST  /v1/price-reports                    price-reports:own      report a wrong amount, 10/min
 *   GET   /v1/price-reports                    price-reports:own      mine, with their answers, a page at a time
 *   GET   /v1/admin/price-reports              price-reports:manage   everybody's (admin network)
 *   PATCH /v1/admin/price-reports/:reportId    price-reports:manage   look into it, or answer
 */
import type { FastifyInstance } from "fastify";
import type { PriceReportController } from "../controllers/price-report.controller.js";

const OWN = { access: { permission: "price-reports:own" } } as const;
const STAFF = { access: { permission: "price-reports:manage", network: "admin" } } as const;
const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: "1 minute" } });

export function priceReportRoutes(
  app: FastifyInstance,
  { controller }: { controller: PriceReportController },
): void {
  app.post("/v1/price-reports", { config: { ...OWN, ...perMinute(10) } }, controller.report);
  app.get("/v1/price-reports", { config: OWN }, controller.listMine);
  app.get("/v1/admin/price-reports", { config: STAFF }, controller.listAll);
  app.patch(
    "/v1/admin/price-reports/:reportId",
    { config: { ...STAFF, ...perMinute(60) } },
    controller.answer,
  );
}
