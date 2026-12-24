import { auditQuote, type QuoteLine } from "../features/quote-audit/index.js";
import type { LineAuditor } from "../features/showrooms/index.js";

import type { Pool } from "pg";
import {
  CachedFairPriceRepository,
  type FairPrice,
  FairPriceService,
  PostgresFairPriceRepository,
} from "../features/fair-price/index.js";
import { InMemoryFairPriceRepository } from "../features/fair-price/testing/in-memory-repository.js";
import { InMemoryPublisher } from "../features/price-management/testing/in-memory-publisher.js";
import { PublishPrice } from "../features/price-management/index.js";
import type { Clock } from "../shared/utils/time.js";

export function createTestPricing(clock: Clock) {
  const repository = new InMemoryFairPriceRepository();
  return {
    repository,
    fairPrices: new FairPriceService(repository, clock),
    publishPrice: new PublishPrice(new InMemoryPublisher(repository), clock),
  };
}

export function priceReader(pool: Pool) {
  return new PostgresFairPriceRepository(pool);
}

export const auditLines: LineAuditor<FairPrice> = (charges, fair) =>
  auditQuote(charges as QuoteLine[], fair);

export function databasePricing(pool: Pool, cached = false) {
  const repository = priceReader(pool);
  return new FairPriceService(
    cached ? new CachedFairPriceRepository(repository, { ttlMs: 60_000 }) : repository,
  );
}
