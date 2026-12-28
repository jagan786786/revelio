import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { FairPriceController } from "../controllers/fair-price.controller.js";

export function fairPriceRoutes(app: FastifyInstance, controller: FairPriceController): void {
  app.get("/v1/variants", { config: { access: PUBLIC } }, controller.listVariants);
  app.get("/v1/fair-price", { config: { access: PUBLIC } }, controller.getFairPrice);
  // These price every car, so fewer of them than of one car's price.
  app.get(
    "/v1/cars",
    { config: { access: PUBLIC, rateLimit: { max: 60, timeWindow: "1 minute" } } },
    controller.listCars,
  );
  app.get(
    "/v1/budget-matches",
    { config: { access: PUBLIC, rateLimit: { max: 30, timeWindow: "1 minute" } } },
    controller.matchBudget,
  );
}
