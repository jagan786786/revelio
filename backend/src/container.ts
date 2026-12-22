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
 *   NotificationService ◀── listens to: offer published (showrooms), enquiry status (enquiries)
 *   CatalogueService · PriceCheckService · AccountService (PersonalDataStore, IdentityProvider)
 *   Clerk (singleton) ─────▶ verifier ─────────────────▶ (route guards)
 *                    └────▶ Backend API ──▶ IdentityProvider (lock a closed account)
 *   systemClock ───────────▶ service and controller (one clock, so "today" agrees)
 */
import type { Config } from "./config/env.js";
import type { AppLogger } from "./shared/logging/logger.js";
import type { RouteDependencies } from "./routes.js";
import { Clerk } from "./shared/auth/clerk.js";
import { ClerkAccountLock, type TokenVerifier } from "./shared/auth/token-verifier.js";
import type { ClosedAccounts } from "./shared/security/access-control.js";
import { Database } from "./shared/database/database.js";
import { systemClock } from "./shared/utils/time.js";
import {
  CachedFairPriceRepository,
  FairPriceService,
  PostgresFairPriceRepository,
  type FairPriceRepository,
} from "./features/fair-price/index.js";
import { AccountService, PostgresPersonalDataStore } from "./features/account/index.js";
import { CatalogueService, PostgresCatalogueRepository } from "./features/catalogue/index.js";
import {
  CompositeEnquiryNotifier,
  EnquiryService,
  LoggingEnquiryNotifier,
  PostgresEnquiryRepository,
} from "./features/enquiries/index.js";
import {
  NotificationService,
  PostgresNotificationRepository,
} from "./features/notifications/index.js";
import { PostgresPriceCheckRepository, PriceCheckService } from "./features/price-checks/index.js";
import { auditQuote, QuoteAuditService, type QuoteLine } from "./features/quote-audit/index.js";
import { PostgresShowroomRepository, ShowroomService } from "./features/showrooms/index.js";

export function createContainer(
  config: Config,
  logger: AppLogger,
): RouteDependencies & { verifier: TokenVerifier | null; closedAccounts: ClosedAccounts } {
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
  // Personal data, and which accounts are closed (access control refuses their tokens).
  const personalData = new PostgresPersonalDataStore(database.pool);
  const notificationService = new NotificationService(
    new PostgresNotificationRepository(database.pool),
  );

  // Adapters for the showrooms feature's ports: the fair-price service is its fair price, and
  // the quote-audit engine audits each showroom's charges (codes are checked by the database
  // constraint and the request schema, so they are quote line codes).
  const showroomService = new ShowroomService(
    new PostgresShowroomRepository(database.pool),
    fairPriceService,
    (charges, fair) => auditQuote(charges as QuoteLine[], fair),
    clock,
    // A recorded quote alerts buyers who priced that car nearby.
    { offerPublished: (event) => notificationService.quotePublished(event) },
    (error) => {
      logger.warn({ err: error }, "new-quote notifications failed");
    },
  );

  // The showroom service is the enquiries' ShowroomDirectory. Every event is logged (ids
  // only) and status changes become an in-app notification for the buyer.
  const enquiryService = new EnquiryService(
    new PostgresEnquiryRepository(database.pool),
    showroomService,
    new CompositeEnquiryNotifier(new LoggingEnquiryNotifier(logger), {
      enquiryCreated: () => Promise.resolve(),
      enquiryStatusChanged: (change) => notificationService.enquiryStatusChanged(change),
    }),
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
    catalogueService: new CatalogueService(new PostgresCatalogueRepository(database.pool)),
    priceCheckService: new PriceCheckService(new PostgresPriceCheckRepository(database.pool)),
    notificationService,
    accountService: new AccountService(
      personalData,
      clerk ? new ClerkAccountLock(() => clerk.client) : null,
      clock,
      (error) => {
        logger.error({ err: error }, "locking a closed account's sign-in failed");
      },
    ),
    verifier: clerk?.verifier ?? null,
    closedAccounts: personalData,
    checkDatabase: () => database.ping(),
    clock,
  };
}
