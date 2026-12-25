/**
 * FEATURE: quote-audit. Checks a dealer's quote, line by line, against the fair price.
 *
 *   routes/ → controllers/ → services/ → engine/ (Strategy per line kind)
 *   dto/ request and response shapes · models/ types and the FairPriceSource port
 *
 * Gets fair prices through the FairPriceSource port; container.ts passes in the fair-price
 * service. Other code imports this feature only through this file.
 */
import { defineFeature } from "../../shared/http/feature.js";
import {
  QuoteAuditController,
  type QuoteAuditUseCase,
} from "./controllers/quote-audit.controller.js";
import { quoteAuditRoutes } from "./routes/quote-audit.routes.js";

export { auditQuote } from "./engine/audit-engine.js";
export { toQuoteAuditJson } from "./dto/quote-audit.response.js";
export type { FairPriceSource, QuoteLine } from "./models/quote-audit.model.js";
export { QuoteAuditService } from "./services/quote-audit.service.js";

export type QuoteAuditDependencies = { quoteAuditService: QuoteAuditUseCase };

export const quoteAuditFeature = defineFeature<QuoteAuditDependencies>({
  name: "quote-audit",
  register: (app, deps) => {
    quoteAuditRoutes(app, {
      controller: new QuoteAuditController(deps.quoteAuditService),
      rateLimitPerMinute: 30,
    });
  },
});
