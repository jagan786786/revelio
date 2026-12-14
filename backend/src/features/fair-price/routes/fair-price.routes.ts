/**
 * ROUTES: which URL goes to which controller method, with which guard and limit.
 *
 *   GET  /v1/variants                    public
 *   GET  /v1/fair-price                  public
 *   POST /v1/admin/ex-showroom-prices    admin only, 10/min
 */
import type { FastifyInstance } from "fastify";
import type { TokenVerifier } from "../../../shared/auth/token-verifier.js";
import { requireRole } from "../../../shared/middleware/auth.js";
import type { FairPriceController } from "../controllers/fair-price.controller.js";

export type FairPriceRouteOptions = {
  controller: FairPriceController;
  /** `null` when Clerk isn't configured: admin routes are not registered at all. */
  verifier: TokenVerifier | null;
  /** Requests per minute per IP for admin writes. */
  adminRateLimitPerMinute: number;
};

export function fairPriceRoutes(app: FastifyInstance, options: FairPriceRouteOptions): void {
  const { controller, verifier } = options;

  app.get("/v1/variants", controller.listVariants);
  app.get("/v1/fair-price", controller.getFairPrice);

  if (verifier === null) {
    app.log.warn("CLERK_SECRET_KEY is not set: admin routes are disabled");
    return;
  }

  app.post(
    "/v1/admin/ex-showroom-prices",
    {
      preHandler: requireRole(verifier, "admin"),
      config: { rateLimit: { max: options.adminRateLimitPerMinute, timeWindow: "1 minute" } },
    },
    controller.publishExShowroomPrice,
  );
}
