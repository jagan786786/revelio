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
 *   OutboxDispatcher ─▶ NotificationService: offer published (showrooms), enquiry status
 *                       (enquiries). Those features store the event with their change; the
 *                       dispatcher (started in server.ts) delivers it, retrying until it works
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
import { OutboxDispatcher } from "./shared/outbox/outbox-dispatcher.js";
import { PostgresOutboxStore } from "./shared/outbox/outbox.js";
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
  ENQUIRY_STATUS_CHANGED,
  EnquiryService,
  LoggingEnquiryNotifier,
  PostgresEnquiryRepository,
  statusChangedEvent,
} from "./features/enquiries/index.js";
import {
  NotificationService,
  PostgresNotificationRepository,
} from "./features/notifications/index.js";
import { PostgresPriceCheckRepository, PriceCheckService } from "./features/price-checks/index.js";
import { auditQuote, QuoteAuditService, type QuoteLine } from "./features/quote-audit/index.js";
import {
  OFFER_PUBLISHED,
  offerPublishedEvent,
  PostgresShowroomRepository,
  ShowroomService,
} from "./features/showrooms/index.js";

export function createContainer(
  config: Config,
  logger: AppLogger,
): RouteDependencies & {
  verifier: TokenVerifier | null;
  closedAccounts: ClosedAccounts;
  outbox: OutboxDispatcher;
} {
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

  const enquiryRepository = new PostgresEnquiryRepository(database.pool);

  // Events the showrooms and enquiries features stored with their changes, turned into in-app
  // notifications. A failure is retried, and a repeat adds nothing (dedupe key).
  const outbox = new OutboxDispatcher(new PostgresOutboxStore(database.pool), {
    handlers: {
      [OFFER_PUBLISHED]: (payload) =>
        notificationService.quotePublished(offerPublishedEvent.parse(payload)),
      [ENQUIRY_STATUS_CHANGED]: async (payload) => {
        const change = await enquiryRepository.findStatusChange(statusChangedEvent.parse(payload));
        if (change) await notificationService.enquiryStatusChanged(change);
      },
    },
    onError: (error, event) => {
      logger.warn({ err: error, event }, "delivering a stored event failed; it will be retried");
    },
  });
  const deliverStoredEvents = () => {
    outbox.wake();
    return Promise.resolve();
  };

  // Adapters for the showrooms feature's ports: the fair-price service is its fair price, and
  // the quote-audit engine audits each showroom's charges (codes are checked by the database
  // constraint and the request schema, so they are quote line codes).
  const showroomService = new ShowroomService(
    new PostgresShowroomRepository(database.pool),
    fairPriceService,
    (charges, fair) => auditQuote(charges as QuoteLine[], fair),
    clock,
    // A recorded quote alerts buyers who priced that car nearby (through the outbox).
    { offerPublished: deliverStoredEvents },
  );

  // The showroom service is the enquiries' ShowroomDirectory. Every event is logged (ids
  // only) and status changes become an in-app notification for the buyer (through the outbox).
  const enquiryService = new EnquiryService(
    enquiryRepository,
    showroomService,
    new CompositeEnquiryNotifier(new LoggingEnquiryNotifier(logger), {
      enquiryCreated: () => Promise.resolve(),
      enquiryStatusChanged: deliverStoredEvents,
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
    outbox,
    checkDatabase: () => database.ping(),
    clock,
  };
}
