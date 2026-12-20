/**
 * ROUTES: which URL goes to which controller method, with its access policy and limit.
 *
 *   GET  /v1/variants                    public
 *   GET  /v1/fair-price                  public
 *   POST /v1/admin/ex-showroom-prices    prices:publish (admin network), 10/min
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { FairPriceController } from "../controllers/fair-price.controller.js";

export type FairPriceRouteOptions = {
  controller: FairPriceController;
  /** Requests per minute per IP for admin writes. */
  adminRateLimitPerMinute: number;
};

export function fairPriceRoutes(app: FastifyInstance, options: FairPriceRouteOptions): void {
  const { controller } = options;

  app.get("/v1/variants", { config: { access: PUBLIC } }, controller.listVariants);
  app.get("/v1/fair-price", { config: { access: PUBLIC } }, controller.getFairPrice);
  app.post(
    "/v1/admin/ex-showroom-prices",
    {
      config: {
        access: { permission: "prices:publish", network: "admin" },
        rateLimit: { max: options.adminRateLimitPerMinute, timeWindow: "1 minute" },
      },
    },
    controller.publishExShowroomPrice,
  );
}
