/**
 * ROUTES:
 *   POST /v1/quote-audits    public, 30/min per caller (each audit prices a car)
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { QuoteAuditController } from "../controllers/quote-audit.controller.js";

export function quoteAuditRoutes(
  app: FastifyInstance,
  options: { controller: QuoteAuditController; rateLimitPerMinute: number },
): void {
  app.post(
    "/v1/quote-audits",
    {
      config: {
        access: PUBLIC,
        rateLimit: { max: options.rateLimitPerMinute, timeWindow: "1 minute" },
      },
    },
    options.controller.audit,
  );
}
