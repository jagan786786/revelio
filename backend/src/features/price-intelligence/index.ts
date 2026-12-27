/**
 * FEATURE: price-intelligence. What showrooms quoted month by month, what buyers paid, and how much
 * is behind each figure.
 *
 *   quote or purchase changes ─▶ outbox ─▶ MarketIngestionService ─▶ observation ─▶ its months
 *   once a day ─▶ reconcile(): whatever was missed, and every month against its sources
 *   GET /v1/market/… ─▶ MarketTrendsService ─▶ engine/coverage.ts: enough showrooms to show it?
 */
import { defineFeature } from "../../shared/http/feature.js";
import { MarketController } from "./controllers/market.controller.js";
import { marketRoutes } from "./routes/market.routes.js";
import type { MarketReviewService } from "./services/market-review.service.js";
import type { MarketTrendsService } from "./services/market-trends.service.js";

export { PostgresMarketReader } from "./repositories/market-reader.pg-repository.js";
export { PostgresMarketReviewRepository } from "./repositories/market-review.pg-repository.js";
export {
  PostgresObservationRepository,
  type MarketSources,
} from "./repositories/observation.pg-repository.js";
export { MarketIngestionService } from "./services/market-ingestion.service.js";
export { MarketReviewService } from "./services/market-review.service.js";
export { MarketTrendsService } from "./services/market-trends.service.js";

export type PriceIntelligenceDependencies = {
  marketTrendsService: MarketTrendsService;
  marketReviewService: MarketReviewService;
};

export const priceIntelligenceFeature = defineFeature<PriceIntelligenceDependencies>({
  name: "price-intelligence",
  register: (app, { marketTrendsService, marketReviewService }) => {
    marketRoutes(app, {
      controller: new MarketController(marketTrendsService, marketReviewService),
    });
  },
});
