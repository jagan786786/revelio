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
import {
  ClerkAccountLock,
  ClerkTeamDirectory,
  type TokenVerifier,
} from "./shared/auth/token-verifier.js";
import type { ClosedAccounts } from "./shared/security/access-control.js";
import { Database } from "./shared/database/database.js";
import { ResendEmailSender } from "./shared/email/email-sender.js";
import { OutboxDispatcher } from "./shared/outbox/outbox-dispatcher.js";
import { PostgresOutboxStore } from "./shared/outbox/outbox.js";
import { systemClock } from "./shared/utils/time.js";
import {
  calculateFairPrice,
  CachedFairPriceRepository,
  FairPriceService,
  PostgresFairPriceRepository,
  toFairPriceJson,
  type FairPrice,
  type FairPriceRepository,
} from "./features/fair-price/index.js";
import {
  PostgresPriceRecordRepository,
  PriceRecordService,
  PublishPrice,
} from "./features/price-management/index.js";
import { PostgresRuleRepository, RuleService } from "./features/tax-rules/index.js";
import { PostgresInsuranceRepository, InsuranceService } from "./features/insurance/index.js";
import { ActivityService, PostgresActivityRepository } from "./features/activity/index.js";
import { AccountService, PostgresPersonalDataStore } from "./features/account/index.js";
import {
  CatalogueService,
  PostgresAreaRepository,
  PostgresCatalogueImporter,
  PostgresCatalogueRepository,
} from "./features/catalogue/index.js";
import { OverviewService, PostgresOverviewRepository } from "./features/overview/index.js";
import {
  blankOldEnquiries,
  BuyerEmail,
  CompositeEnquiryNotifier,
  createdEvent,
  ENQUIRY_CREATED,
  ENQUIRY_STATUS_CHANGED,
  EnquiryService,
  LoggingEnquiryNotifier,
  NewEnquiryAlert,
  PostgresEnquiryRepository,
  statusChangedEvent,
} from "./features/enquiries/index.js";
import {
  NotificationService,
  PostgresNotificationRepository,
} from "./features/notifications/index.js";
import { PostgresPriceCheckRepository, PriceCheckService } from "./features/price-checks/index.js";
import { auditQuote, QuoteAuditService, type QuoteLine } from "./features/quote-audit/index.js";
import { ActivityRoleLog, TeamService } from "./features/team/index.js";
import {
  OFFER_PUBLISHED,
  OfferEntryCheck,
  offerPublishedEvent,
  OfferRecordService,
  PostgresOfferRecordRepository,
  PostgresShowroomRepository,
  ShowroomService,
  type LineAuditor,
} from "./features/showrooms/index.js";

export function createContainer(
  config: Config,
  logger: AppLogger,
): RouteDependencies & {
  verifier: TokenVerifier | null;
  closedAccounts: ClosedAccounts;
  outbox: OutboxDispatcher;
  /** Blanks buyers' details in enquiries closed long ago; does nothing unless configured. */
  blankOldEnquiries: () => Promise<number>;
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

  const priceRecords = new PostgresPriceRecordRepository(database.pool);
  const insurance = new PostgresInsuranceRepository(database.pool);
  const fairPriceService = new FairPriceService(fairPriceRepository, clock);
  // Personal data, and which accounts are closed (access control refuses their tokens).
  const personalData = new PostgresPersonalDataStore(database.pool);
  const notificationService = new NotificationService(
    new PostgresNotificationRepository(database.pool, config.quoteAge.hiddenAfterDays),
  );

  const enquiryRepository = new PostgresEnquiryRepository(database.pool);

  const sender = config.email && new ResendEmailSender(config.email);
  const appUrl = config.email?.appUrl ?? "";
  const alertsTo = config.email?.enquiryAlertsTo ?? [];
  const newEnquiryAlert =
    sender && alertsTo.length > 0
      ? new NewEnquiryAlert(sender, { recipients: alertsTo, appUrl })
      : null;
  const wantsUpdates = async (userId: string) =>
    (await notificationService.getPreferences(userId)).enquiryUpdates;
  const buyerEmail =
    sender && clerk
      ? new BuyerEmail(sender, new ClerkTeamDirectory(() => clerk.client), wantsUpdates, appUrl)
      : null;

  // Events the showrooms and enquiries features stored with their changes, turned into in-app
  // notifications. A failure is retried, and a repeat adds nothing (dedupe key).
  const outbox = new OutboxDispatcher(new PostgresOutboxStore(database.pool), {
    handlers: {
      [OFFER_PUBLISHED]: (payload) =>
        notificationService.quotePublished(offerPublishedEvent.parse(payload)),
      [ENQUIRY_CREATED]: async (payload) => {
        if (!newEnquiryAlert) return;
        const enquiry = await enquiryRepository.findForAdmin(createdEvent.parse(payload).enquiryId);
        if (enquiry) await newEnquiryAlert.send(enquiry);
      },
      [ENQUIRY_STATUS_CHANGED]: async (payload) => {
        const change = await enquiryRepository.findStatusChange(statusChangedEvent.parse(payload));
        if (!change) return;
        // Both can be repeated safely: a retry after a failed email adds no second notification.
        await notificationService.enquiryStatusChanged(change);
        await buyerEmail?.send(change);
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
  const showroomRepository = new PostgresShowroomRepository(
    database.pool,
    config.quoteAge.hiddenAfterDays,
  );
  const auditLines: LineAuditor<FairPrice> = (charges, fair) =>
    auditQuote(charges as QuoteLine[], fair);
  const showroomService = new ShowroomService(
    showroomRepository,
    fairPriceService,
    auditLines,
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
      enquiryCreated: deliverStoredEvents,
      enquiryStatusChanged: deliverStoredEvents,
    }),
    (error) => {
      logger.warn({ err: error }, "enquiry notifier failed");
    },
  );

  return {
    fairPriceService,
    priceRecordService: new PriceRecordService(priceRecords, clock),
    publishPrice: new PublishPrice(priceRecords, clock),
    insuranceService: new InsuranceService(insurance, clock),
    offerRecordService: new OfferRecordService(
      new PostgresOfferRecordRepository(database.pool),
      new OfferEntryCheck(showroomRepository, fairPriceService, auditLines, clock),
      config.quoteAge,
      clock,
      () => {
        outbox.wake();
      },
    ),
    ruleService: new RuleService(
      new PostgresRuleRepository(database.pool),
      {
        calculate: calculateFairPrice,
        listTaxRules: (place, date) => fairPriceRepository.listTaxRules(place, date),
        findInsuranceBand: (state, date) => fairPriceRepository.findInsuranceBand(state, date),
        listInsurance: (today) => insurance.listInsurance(today),
      },
      clock,
    ),
    teamService: new TeamService(
      clerk ? new ClerkTeamDirectory(() => clerk.client) : null,
      new ActivityRoleLog(database.pool),
    ),
    activityService: new ActivityService(new PostgresActivityRepository(database.pool)),
    // The fair-price service is the quote audit's FairPriceSource (port → adapter).
    quoteAuditService: new QuoteAuditService(fairPriceService, toFairPriceJson),
    showroomService,
    enquiryService,
    catalogueService: new CatalogueService(new PostgresCatalogueRepository(database.pool), clock),
    catalogueImporter: new PostgresCatalogueImporter(database.pool),
    areaRepository: new PostgresAreaRepository(database.pool),
    overviewService: new OverviewService(
      new PostgresOverviewRepository(database.pool),
      config.quoteAge,
      clock,
    ),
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
    blankOldEnquiries: () =>
      config.enquiryKeepDays === null
        ? Promise.resolve(0)
        : blankOldEnquiries(database.pool, config.enquiryKeepDays),
    checkDatabase: () => database.ping(),
    clock,
  };
}
