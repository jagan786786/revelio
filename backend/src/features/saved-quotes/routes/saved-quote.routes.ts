/**
 * ROUTES (all saved-quotes:own, the caller's own only):
 *   POST   /v1/saved-quotes                    save a dealer's quote (Idempotency-Key), 30/min
 *   GET    /v1/saved-quotes                    mine, newest first, a page at a time
 *   GET    /v1/saved-quotes/:quoteId           one, at a version or the current one
 *   POST   /v1/saved-quotes/:quoteId/versions  the next version, 30/min
 *   DELETE /v1/saved-quotes/:quoteId           hide it with all its versions (soft delete)
 */
import type { FastifyInstance } from "fastify";
import type { SavedQuoteController } from "../controllers/saved-quote.controller.js";

const OWN = { access: { permission: "saved-quotes:own" } } as const;
// Each one prices a car.
const WRITE = { ...OWN, rateLimit: { max: 30, timeWindow: "1 minute" } } as const;

export function savedQuoteRoutes(
  app: FastifyInstance,
  { controller }: { controller: SavedQuoteController },
): void {
  const one = "/v1/saved-quotes/:quoteId";
  app.post("/v1/saved-quotes", { config: WRITE }, controller.save);
  app.get("/v1/saved-quotes", { config: OWN }, controller.list);
  app.get(one, { config: OWN }, controller.get);
  app.post(`${one}/versions`, { config: WRITE }, controller.revise);
  app.delete(one, { config: OWN }, controller.remove);
}
