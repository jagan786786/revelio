/**
 * FEATURE: quote-comparison. A buyer's saved quotes side by side.
 * Reads them through the OwnedQuoteReader port (container.ts passes in saved-quotes).
 */
import { defineFeature } from "../../shared/http/feature.js";
import { QuoteComparisonController } from "./controllers/quote-comparison.controller.js";
import { quoteComparisonRoutes } from "./routes/quote-comparison.routes.js";
import type { QuoteComparisonService } from "./services/quote-comparison.service.js";

export type { ComparableQuote, OwnedQuoteReader } from "./models/quote-comparison.model.js";
export { QuoteComparisonService } from "./services/quote-comparison.service.js";

export type QuoteComparisonDependencies = { quoteComparisonService: QuoteComparisonService };

export const quoteComparisonFeature = defineFeature<QuoteComparisonDependencies>({
  name: "quote-comparison",
  register: (app, { quoteComparisonService }) => {
    quoteComparisonRoutes(app, {
      controller: new QuoteComparisonController(quoteComparisonService),
    });
  },
});
