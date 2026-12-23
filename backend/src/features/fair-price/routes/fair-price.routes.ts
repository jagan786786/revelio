/**
 * ROUTES: which URL goes to which controller method, with its access policy and limit.
 *
 *   GET  /v1/variants                    public
 *   GET  /v1/fair-price                  public
 *   POST /v1/admin/ex-showroom-prices    prices:publish (admin network), 10/min
 *   GET  /v1/admin/ex-showroom-prices    prices:publish (admin network) every version
 *   POST /v1/admin/ex-showroom-prices/:priceId/correct    prices:publish (admin network)
 *   POST /v1/admin/imports/ex-showroom-prices             prices:publish (admin network)
 *   POST /v1/admin/ex-showroom-prices/:priceId/withdraw   prices:publish (admin network)
 */
import type { FastifyInstance } from "fastify";
import { IMPORT_BODY_LIMIT } from "../../../shared/database/import-rows.js";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { FairPriceController } from "../controllers/fair-price.controller.js";

export type FairPriceRouteOptions = {
  controller: FairPriceController;
  /** Requests per minute per admin for writes. */
  adminRateLimitPerMinute: number;
};

export function fairPriceRoutes(app: FastifyInstance, options: FairPriceRouteOptions): void {
  const { controller } = options;

  app.get("/v1/variants", { config: { access: PUBLIC } }, controller.listVariants);
  app.get("/v1/fair-price", { config: { access: PUBLIC } }, controller.getFairPrice);

  const access = { permission: "prices:publish", network: "admin" } as const;
  const write = {
    access,
    rateLimit: { max: options.adminRateLimitPerMinute, timeWindow: "1 minute" },
  };
  const prices = "/v1/admin/ex-showroom-prices";
  app.get(prices, { config: { access } }, controller.listPrices);
  app.post(prices, { config: write }, controller.publishExShowroomPrice);
  app.post(`${prices}/:priceId/correct`, { config: write }, controller.correctPrice);
  app.post(
    "/v1/admin/imports/ex-showroom-prices",
    { config: write, bodyLimit: IMPORT_BODY_LIMIT },
    controller.importPrices,
  );
  app.post(`${prices}/:priceId/withdraw`, { config: write }, controller.withdrawPrice);
}
