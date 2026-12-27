/**
 * ROUTES:
 *   GET  /v1/market/trends            public            one figure, month by month
 *   GET  /v1/market/cities            public            where we have showrooms
 *   GET  /v1/market/insurance         public            premiums for the same cover
 *   GET  /v1/market/dealer-accuracy   public            final bills against accepted quotes
 *   GET  /v1/admin/market/reviews     market:review     prices far from the others (admin network)
 *   POST /v1/admin/market/reviews/:reviewId/decision  market:review  does it count? 60/min
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { MarketController } from "../controllers/market.controller.js";

const OPEN = { access: PUBLIC } as const;
const REVIEWER = { access: { permission: "market:review", network: "admin" } } as const;

export function marketRoutes(
  app: FastifyInstance,
  { controller }: { controller: MarketController },
): void {
  app.get("/v1/market/trends", { config: OPEN }, controller.trend);
  app.get("/v1/market/cities", { config: OPEN }, controller.cities);
  app.get("/v1/market/insurance", { config: OPEN }, controller.insurance);
  app.get("/v1/market/dealer-accuracy", { config: OPEN }, controller.accuracy);
  app.get("/v1/admin/market/reviews", { config: REVIEWER }, controller.listReviews);
  app.post(
    "/v1/admin/market/reviews/:reviewId/decision",
    { config: { ...REVIEWER, rateLimit: { max: 60, timeWindow: "1 minute" } } },
    controller.decide,
  );
}
