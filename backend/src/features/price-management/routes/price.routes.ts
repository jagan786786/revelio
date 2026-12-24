import type { FastifyInstance } from "fastify";
import { IMPORT_BODY_LIMIT } from "../../../shared/database/import-rows.js";
import type { PriceController } from "../controllers/price.controller.js";

export type PriceRouteOptions = {
  controller: PriceController;
  /** Requests per minute per admin for writes. */
  adminRateLimitPerMinute: number;
};

export function priceRoutes(app: FastifyInstance, options: PriceRouteOptions): void {
  const { controller } = options;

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
