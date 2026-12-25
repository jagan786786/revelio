/**
 * FEATURE: saved-quotes. Dealers' quotes a buyer keeps, with every version.
 * Audits them through the QuoteAuditor port (container.ts passes in quote-audit).
 */
import { defineFeature } from "../../shared/http/feature.js";
import { SavedQuoteController } from "./controllers/saved-quote.controller.js";
import { savedQuoteRoutes } from "./routes/saved-quote.routes.js";
import type { SavedQuoteService } from "./services/saved-quote.service.js";

export type { AuditSnapshot, SavedQuote } from "./models/saved-quote.model.js";
export { PostgresSavedQuoteRepository } from "./repositories/saved-quote.pg-repository.js";
export { SavedQuoteService } from "./services/saved-quote.service.js";

export type SavedQuoteDependencies = { savedQuoteService: SavedQuoteService };

export const savedQuoteFeature = defineFeature<SavedQuoteDependencies>({
  name: "saved-quotes",
  register: (app, { savedQuoteService }) => {
    savedQuoteRoutes(app, { controller: new SavedQuoteController(savedQuoteService) });
  },
});
