/**
 * Composition root: builds every object once, at start-up, and is the only file that knows
 * which implementation backs each interface. Tests skip it and pass fakes instead.
 *
 *   Database (singleton) ─▶ PostgresFairPriceRepository
 *                           └▶ CachedFairPriceRepository (decorator, reference data)
 *                               └▶ FairPriceService ─▶ (controllers, in routes.ts)
 *                                   └▶ QuoteAuditService (via its FairPriceSource port)
 *   Clerk (singleton) ─────▶ verifier ─────────────────▶ (route guards)
 *   systemClock ───────────▶ service and controller (one clock, so "today" agrees)
 */
import type { Config } from "./config/env.js";
import type { RouteDependencies } from "./routes.js";
import { Clerk } from "./shared/auth/clerk.js";
import { Database } from "./shared/database/database.js";
import { systemClock } from "./shared/utils/time.js";
import {
  CachedFairPriceRepository,
  FairPriceService,
  PostgresFairPriceRepository,
  type FairPriceRepository,
} from "./features/fair-price/index.js";
import { QuoteAuditService } from "./features/quote-audit/index.js";

export function createContainer(config: Config): RouteDependencies {
  const database = Database.connect({
    connectionString: config.databaseUrl,
    max: config.databasePoolMax,
  });
  const clerk = config.clerk ? Clerk.init(config.clerk) : null;
  const clock = systemClock;

  let fairPriceRepository: FairPriceRepository = new PostgresFairPriceRepository(database.pool);
  if (config.fairPriceCacheTtlSeconds > 0) {
    fairPriceRepository = new CachedFairPriceRepository(fairPriceRepository, {
      ttlMs: config.fairPriceCacheTtlSeconds * 1_000,
    });
  }

  const fairPriceService = new FairPriceService(fairPriceRepository, clock);

  return {
    fairPriceService,
    // The fair-price service is the quote audit's FairPriceSource (port → adapter).
    quoteAuditService: new QuoteAuditService(fairPriceService),
    verifier: clerk?.verifier ?? null,
    checkDatabase: () => database.ping(),
    clock,
  };
}
