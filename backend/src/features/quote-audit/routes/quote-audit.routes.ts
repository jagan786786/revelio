/**
 * ROUTES:
 *   POST /v1/quote-audits    public, 30/min per IP (each audit prices a car)
 */
import type { FastifyInstance } from "fastify";
import type { QuoteAuditController } from "../controllers/quote-audit.controller.js";

export function quoteAuditRoutes(
  app: FastifyInstance,
  options: { controller: QuoteAuditController; rateLimitPerMinute: number },
): void {
  app.post(
    "/v1/quote-audits",
    { config: { rateLimit: { max: options.rateLimitPerMinute, timeWindow: "1 minute" } } },
    options.controller.audit,
  );
}
