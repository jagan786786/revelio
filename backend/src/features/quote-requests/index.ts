/**
 * FEATURE: quote-requests. A buyer gets competing prices from showrooms without telling them who they
 * are; choosing one makes an enquiry (EnquiryWriter port). Prices given here are never public: a
 * public quote goes through the showrooms feature and its review, separately.
 */
import { defineFeature } from "../../shared/http/feature.js";
import type { Clock } from "../../shared/utils/time.js";
import { QuoteRequestController } from "./controllers/quote-request.controller.js";
import { quoteRequestRoutes } from "./routes/quote-request.routes.js";
import type { QuoteRequestService } from "./services/quote-request.service.js";

export { answeredEvent, requestedEvent } from "./dto/quote-request.request.js";
export { QUOTE_ANSWERED, QUOTE_REQUESTED } from "./models/quote-request.model.js";
export { PostgresQuoteRequestRepository } from "./repositories/quote-request.pg-repository.js";
export { QuoteRequestService } from "./services/quote-request.service.js";

export type QuoteRequestDependencies = { quoteRequestService: QuoteRequestService; clock: Clock };

export const quoteRequestFeature = defineFeature<QuoteRequestDependencies>({
  name: "quote-requests",
  register: (app, { quoteRequestService, clock }) => {
    quoteRequestRoutes(app, { controller: new QuoteRequestController(quoteRequestService, clock) });
  },
});
