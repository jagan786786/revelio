/**
 * ROUTES (all price-checks:own, the caller's own records only):
 *   PUT    /v1/price-checks    save a check (idempotent), 60/min
 *   GET    /v1/price-checks    my history, newest first
 *   DELETE /v1/price-checks    clear my history (soft delete: rows are kept, hidden)
 */
import type { FastifyInstance } from "fastify";
import type { PriceCheckController } from "../controllers/price-check.controller.js";

const OWN = { access: { permission: "price-checks:own" } } as const;

export function priceCheckRoutes(
  app: FastifyInstance,
  options: { controller: PriceCheckController },
): void {
  const { controller } = options;
  app.put(
    "/v1/price-checks",
    { config: { ...OWN, rateLimit: { max: 60, timeWindow: "1 minute" } } },
    controller.save,
  );
  app.get("/v1/price-checks", { config: OWN }, controller.list);
  app.delete("/v1/price-checks", { config: OWN }, controller.clear);
}
