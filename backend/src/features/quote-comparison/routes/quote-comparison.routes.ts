/**
 * ROUTES:
 *   POST /v1/quote-comparisons   saved-quotes:own   two to four of the caller's saved versions
 */
import type { FastifyInstance } from "fastify";
import type { QuoteComparisonController } from "../controllers/quote-comparison.controller.js";

export function quoteComparisonRoutes(
  app: FastifyInstance,
  { controller }: { controller: QuoteComparisonController },
): void {
  const config = { access: { permission: "saved-quotes:own" } } as const;
  app.post("/v1/quote-comparisons", { config }, controller.compare);
}
