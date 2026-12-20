/**
 * Composition root: builds every object once, at start-up, and is the only file that knows
 * which implementation backs each interface. Tests skip it and pass fakes instead.
 *
 *   Database (singleton) ─▶ PostgresFairPriceRepository
 *                           └▶ CachedFairPriceRepository (decorator, reference data)
 *                               └▶ FairPriceService ─▶ (controllers, in routes.ts)
 *                                   └▶ QuoteAuditService (via its FairPriceSource port)
 *                                   └▶ ShowroomService (FairPriceSource + LineAuditor ports)
 *                                       └▶ EnquiryService (ShowroomDirectory port, notifier)
 *   Clerk (singleton) ─────▶ verifier ─────────────────▶ (route guards)
 *   systemClock ───────────▶ service and controller (one clock, so "today" agrees)
 */
import type { Config } from "./config/env.js";
import type { AppLogger } from "./shared/logging/logger.js";
import type { RouteDependencies } from "./routes.js";
import { Clerk } from "./shared/auth/clerk.js";
import type { TokenVerifier } from "./shared/auth/token-verifier.js";
import { Database } from "./shared/database/database.js";
import { systemClock } from "./shared/utils/time.js";
import {
  CachedFairPriceRepository,
  FairPriceService,
  PostgresFairPriceRepository,
  type FairPriceRepository,
} from "./features/fair-price/index.js";
import {
  EnquiryService,
  LoggingEnquiryNotifier,
  PostgresEnquiryRepository,
} from "./features/enquiries/index.js";
import { auditQuote, QuoteAuditService, type QuoteLine } from "./features/quote-audit/index.js";
import { PostgresShowroomRepository, ShowroomService } from "./features/showrooms/index.js";

export function createContainer(
  config: Config,
  logger: AppLogger,
): RouteDependencies & { verifier: TokenVerifier | null } {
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

  // Adapters for the showrooms feature's ports: the fair-price service is its fair price, and
  // the quote-audit engine audits each showroom's charges (codes are checked by the database
  // constraint and the request schema, so they are quote line codes).
  const showroomService = new ShowroomService(
    new PostgresShowroomRepository(database.pool),
    fairPriceService,
    (charges, fair) => auditQuote(charges as QuoteLine[], fair),
    clock,
  );

  // The showroom service is the enquiries' ShowroomDirectory; the notifier only logs ids.
  const enquiryService = new EnquiryService(
    new PostgresEnquiryRepository(database.pool),
    showroomService,
    new LoggingEnquiryNotifier(logger),
    (error) => {
      logger.warn({ err: error }, "enquiry notifier failed");
    },
  );

  return {
    fairPriceService,
    // The fair-price service is the quote audit's FairPriceSource (port → adapter).
    quoteAuditService: new QuoteAuditService(fairPriceService),
    showroomService,
    enquiryService,
    verifier: clerk?.verifier ?? null,
    checkDatabase: () => database.ping(),
    clock,
  };
}
