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
 *   OfferReviewService ─▶ a quote is public once approved
 *   Metrics ─▶ GET /metrics and AlertMonitor ─▶ OnCall (log, email)
 *   OutboxDispatcher ─▶ NotificationService: offer approved (showrooms), enquiry status
 *                       (enquiries). Those features store the event with their change; the
 *                       dispatcher (started in server.ts) delivers it, retrying until it works
 *   CatalogueService · PriceCheckService · AccountService (PersonalDataStore, IdentityProvider)
 *   Clerk (singleton) ─────▶ verifier ─────────────────▶ (route guards)
 *                    └────▶ Backend API ──▶ IdentityProvider (lock a closed account)
 *   systemClock ───────────▶ service and controller (one clock, so "today" agrees)
 */
import type { Config } from "./config/env.js";
import { OFFERS_CHANGED, offersChangedEvent } from "./shared/domain/offers-changed.js";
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
import { BrevoEmailSender } from "./shared/email/brevo-email-sender.js";
import type { FastifyRateLimitStoreCtor } from "@fastify/rate-limit";
import { RedisCounter } from "./shared/rate-limit/redis-counter.js";
import { sharedLimits } from "./shared/rate-limit/shared-limits.js";
import { OutboxDispatcher } from "./shared/outbox/outbox-dispatcher.js";
import { PostgresOutboxStore } from "./shared/outbox/outbox.js";
import { AlertMonitor } from "./shared/monitoring/alert-monitor.js";
import { JobLog } from "./shared/monitoring/job-log.js";
import { Metrics } from "./shared/monitoring/metrics.js";
import {
  APP_ERRORS,
  JOBS,
  LIMIT_FALLBACKS,
  MARKET_CORRECTIONS,
  POOL_WAIT_SECONDS,
} from "./shared/monitoring/names.js";
import { OnCall } from "./shared/monitoring/on-call.js";
import { systemClock } from "./shared/utils/time.js";
import {
  calculateFairPrice,
  findRuleProblems,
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
  CarPhotoService,
  CatalogueService,
  PostgresAreaRepository,
  PostgresCarPhotoRepository,
  PostgresCatalogueImporter,
  PostgresCatalogueRepository,
  PostgresContactCheckRepository,
  ContactCheckService,
} from "./features/catalogue/index.js";
import { OverviewService, PostgresOverviewRepository } from "./features/overview/index.js";
import {
  blankOldEnquiries,
  BuyerEmail,
  CompositeEnquiryNotifier,
  createdEvent,
  ENQUIRY_CREATED,
  ENQUIRY_STATUS_CHANGED,
  EnquiryForwarding,
  EnquiryService,
  LeadService,
  SALE_REPORTED,
  saleReportedEvent,
  LoggingEnquiryNotifier,
  NewEnquiryAlert,
  PostgresEnquiryRepository,
  PostgresLeadRepository,
  ShowroomEmail,
  statusChangedEvent,
  writeEnquiry,
} from "./features/enquiries/index.js";
import {
  DealerNews,
  NotificationService,
  PostgresNotificationRepository,
} from "./features/notifications/index.js";
import { PostgresPriceCheckRepository, PriceCheckService } from "./features/price-checks/index.js";
import {
  PostgresPriceReportRepository,
  PRICE_REPORT_CHANGED,
  PriceReportService,
  reportChangedEvent,
} from "./features/price-reports/index.js";
import {
  QuoteComparisonService,
  type OwnedQuoteReader,
} from "./features/quote-comparison/index.js";
import {
  auditQuote,
  QuoteAuditService,
  toQuoteAuditJson,
  type QuoteLine,
} from "./features/quote-audit/index.js";
import { PostgresSavedQuoteRepository, SavedQuoteService } from "./features/saved-quotes/index.js";
import {
  LOWER_PRICE,
  MORE_WATCHERS,
  moreWatchersEvent,
  PRICE_WANTED,
  priceWantedEvent,
  lowerPriceEvent,
  PostgresWishlistRepository,
  WishlistService,
  type OfferSource,
} from "./features/wishlist/index.js";
import { DomainError } from "./shared/errors/problem.js";
import { NEARBY_RADIUS_KM } from "./shared/domain/nearby.js";
import { paise } from "./shared/utils/money.js";
import { WORK_ASSIGNED, workAssignedEvent } from "./shared/database/assign-work.js";
import {
  BRANCH_DECIDED,
  branchDecidedEvent,
  DEALER_DECIDED,
  dealerDecidedEvent,
  DealerService,
  PostgresDealerRepository,
} from "./features/dealers/index.js";
import { InventoryService, PostgresInventoryRepository } from "./features/inventory/index.js";
import {
  answeredEvent,
  QUOTE_ANSWERED,
  QUOTE_REQUESTED,
  requestedEvent,
  PostgresQuoteRequestRepository,
  QuoteRequestService,
} from "./features/quote-requests/index.js";
import {
  blankOldTestDrives,
  cancelTestDrivesOfClosedAccount,
  changedEvent,
  TEST_DRIVE_CHANGED,
  PostgresTestDriveRepository,
  TestDriveService,
} from "./features/test-drives/index.js";
import {
  MarketIngestionService,
  MarketReviewService,
  MarketTrendsService,
  PostgresMarketReader,
  PostgresMarketReviewRepository,
  PostgresObservationRepository,
  type MarketSources,
} from "./features/price-intelligence/index.js";
import {
  PostgresPurchaseReportRepository,
  type ForgetPurchases,
  purchaseMarketSource,
  PurchaseReportService,
  withdrawPurchasesOfClosedAccount,
} from "./features/purchase-reports/index.js";
import {
  MARKET_SOURCE_CHANGED,
  marketSourceChangedEvent,
  PLACE_RENAMED,
  placeRenamedEvent,
  SHOWROOM_LINKED,
  showroomLinkedEvent,
} from "./shared/domain/market-source.js";
import { ActivityRoleLog, TeamService } from "./features/team/index.js";
import {
  missingCharges,
  offerMarketSource,
  OFFER_PUBLISHED,
  OfferEntryCheck,
  offerPublishedEvent,
  OfferRecordService,
  OfferReviewService,
  PostgresOfferReviewRepository,
  PostgresOfferRecordRepository,
  PostgresShowroomRepository,
  ShowroomService,
  type LineAuditor,
} from "./features/showrooms/index.js";

export type ProcessOptions = {
  /** What Postgres calls this process's connections. */
  name?: string;
  /** How often to look for stored events. The API is told of its own; a worker isn't. */
  pollMs?: number;
};

export function createContainer(
  config: Config,
  logger: AppLogger,
  { name = "fairquote-api", pollMs }: ProcessOptions = {},
): RouteDependencies & {
  verifier: TokenVerifier | null;
  closedAccounts: ClosedAccounts;
  outbox: OutboxDispatcher;
  /** Where requests are counted; null = in each process. */
  limitStore: FastifyRateLimitStoreCtor | null;
  /** Ends the connections that aren't the database's. */
  closeConnections: () => void;
  alerts: AlertMonitor;
  jobLog: JobLog;
  /** Writes the end of role changes that were cut off. */
  settleRoleChanges: () => Promise<number>;
  /** Blanks buyers' details in enquiries and test drives over long ago; does nothing unless configured. */
  blankOldEnquiries: () => Promise<number>;
  /** Accounts closed through an older API: takes their id out of tables it didn't know. */
  finishClosedAccounts: () => Promise<number>;
  /** Looks at the prices of shortlisted cars that nobody has looked at today. */
  lookAtUncheckedPrices: (stop?: AbortSignal) => Promise<number>;
  /** Compares the market figures with their sources, once a day; null = it ran already. */
  reconcileMarket: (stop?: AbortSignal) => Promise<{ missed: number; drifted: number } | null>;
} {
  const metrics = new Metrics();
  const database = Database.connect({
    connectionString: config.databaseUrl,
    max: config.databasePoolMax,
    name,
    onWait: (seconds) => {
      metrics.observe(POOL_WAIT_SECONDS, "Time waiting for a database connection", seconds);
    },
  });
  const counter = config.redisUrl
    ? new RedisCounter(config.redisUrl, (error) => {
        logger.warn({ err: error }, "Redis: connection failed; it is tried again");
      })
    : null;
  const limitStore =
    counter &&
    sharedLimits({
      counter,
      onFallback: (error) => {
        metrics.count(LIMIT_FALLBACKS, "Requests counted by this process alone");
        if (error) logger.warn({ err: error }, "Redis didn't count a request; counting here");
      },
    });
  const clerk = config.clerk ? Clerk.init(config.clerk) : null;
  const clock = systemClock;

  let fairPriceRepository: FairPriceRepository = new PostgresFairPriceRepository(database.pool);
  if (config.fairPriceCacheTtlSeconds > 0) {
    fairPriceRepository = new CachedFairPriceRepository(fairPriceRepository, {
      ttlMs: config.fairPriceCacheTtlSeconds * 1_000,
    });
  }

  const priceRecords = new PostgresPriceRecordRepository(database.pool, findRuleProblems);
  const rules = new PostgresRuleRepository(database.pool, findRuleProblems);
  const insurance = new PostgresInsuranceRepository(database.pool);
  const fairPriceService = new FairPriceService(fairPriceRepository, clock);
  // Market figures: made from reviewed quotes and approved purchases, which those features read out.
  const marketSources: MarketSources = {
    showroom_offer: offerMarketSource,
    purchase_report: purchaseMarketSource,
  };
  const observations = new PostgresObservationRepository(
    database.pool,
    marketSources,
    config.market.unusualBps,
  );
  // A purchase that is taken back leaves the figures with it, not some time after.
  const forgetPurchases: ForgetPurchases = (client, ids) =>
    observations.forgetPurchases(client, ids);

  // Personal data, and which accounts are closed (access control refuses their tokens).
  const personalData = new PostgresPersonalDataStore(database.pool, async (client, userId) => {
    await cancelTestDrivesOfClosedAccount(client, userId);
    await withdrawPurchasesOfClosedAccount(client, userId, forgetPurchases);
  });
  const notificationService = new NotificationService(
    new PostgresNotificationRepository(database.pool, config.quoteAge.hiddenAfterDays),
  );

  const enquiryRepository = new PostgresEnquiryRepository(
    database.pool,
    config.quoteAge.hiddenAfterDays,
  );

  // The dealer portal. A chosen price becomes an ordinary enquiry, on the same transaction.
  const dealers = new PostgresDealerRepository(database.pool);
  const quoteRequests = new PostgresQuoteRequestRepository(database.pool, writeEnquiry);
  const leads = new PostgresLeadRepository(database.pool);
  const testDrives = new PostgresTestDriveRepository(database.pool);

  const dealerNews = new DealerNews(notificationService);
  const staffOf = async (branchId: string, assignedTo: string | null = null) => ({
    staff: await dealers.staffToTell(branchId, assignedTo),
    branchId,
  });

  const sender = config.email && new BrevoEmailSender(config.email);
  const appUrl = config.email?.appUrl ?? "";
  const alertsTo = config.email?.enquiryAlertsTo ?? [];
  const newEnquiryAlert =
    sender && alertsTo.length > 0
      ? new NewEnquiryAlert(sender, { recipients: alertsTo, appUrl })
      : null;
  const forwarding = new EnquiryForwarding(
    enquiryRepository,
    sender && config.email?.toShowrooms ? new ShowroomEmail(sender) : null,
    newEnquiryAlert,
  );
  const wantsUpdates = async (userId: string) =>
    (await notificationService.getPreferences(userId)).enquiryUpdates;
  const buyerEmail =
    sender && clerk
      ? new BuyerEmail(sender, new ClerkTeamDirectory(() => clerk.client), wantsUpdates, appUrl)
      : null;

  const marketIngestion = new MarketIngestionService(
    observations,
    async ({ variantId, pincode, ownerType, paymentMode, pricedOn, charges }) => {
      try {
        const purchase = { variantId, pincode, ownerType, paymentMode, asOf: pricedOn };
        return missingCharges({ charges }, await fairPriceService.calculate(purchase)).length === 0;
      } catch (error) {
        // No price for that car, place and day: we can't tell.
        if (error instanceof DomainError && error.status < 500) return null;
        throw error;
      }
    },
  );

  // Events the showrooms and enquiries features stored with their changes, turned into in-app
  // notifications. A failure is retried, and a repeat adds nothing (dedupe key).
  const outboxStore = new PostgresOutboxStore(database.pool);
  const outbox = new OutboxDispatcher(outboxStore, {
    ...(pollMs === undefined ? {} : { pollMs }),
    handlers: {
      [DEALER_DECIDED]: async (payload) => {
        const event = dealerDecidedEvent.parse(payload);
        const news = await dealers.dealerNews(event);
        const key = `dealer:${event.dealerId}:${String(event.version)}`;
        if (news) await dealerNews.decided(key, event.status, news);
      },
      [BRANCH_DECIDED]: async (payload) => {
        const event = branchDecidedEvent.parse(payload);
        const news = await dealers.branchNews(event);
        const key = `branch:${event.branchId}:${String(event.version)}`;
        if (news) await dealerNews.decided(key, event.status, news);
      },
      [WORK_ASSIGNED]: async (payload) => {
        const work = workAssignedEvent.parse(payload);
        const worker = await dealers.findWorker(work.membershipId, work.branchId);
        if (worker) await dealerNews.assigned(work, worker);
      },
      [QUOTE_REQUESTED]: async (payload) => {
        for (const asked of await quoteRequests.invited(requestedEvent.parse(payload))) {
          await dealerNews.priceWanted(await staffOf(asked.branchId), asked);
        }
      },
      [QUOTE_ANSWERED]: async (payload) => {
        const event = answeredEvent.parse(payload);
        const news = await quoteRequests.answerNews(event);
        if (news) await dealerNews.priceGiven(event, news);
      },
      [SALE_REPORTED]: async (payload) => {
        const { enquiryId } = saleReportedEvent.parse(payload);
        const news = await leads.news(enquiryId);
        if (news) await dealerNews.saleReported(enquiryId, news);
      },
      [TEST_DRIVE_CHANGED]: async (payload) => {
        const event = changedEvent.parse(payload);
        const news = await testDrives.news(event);
        if (!news) return;
        await dealerNews.testDriveChanged(
          event,
          news,
          await staffOf(news.branchId, news.assignedTo),
        );
      },
      [OFFER_PUBLISHED]: async (payload) => {
        const event = offerPublishedEvent.parse(payload);
        await notificationService.quotePublished(event);
        await wishlistService.offersChanged(event);
      },
      [OFFERS_CHANGED]: (payload) =>
        wishlistService.offersChanged(offersChangedEvent.parse(payload)),
      [MARKET_SOURCE_CHANGED]: (payload) =>
        marketIngestion.sourceChanged(marketSourceChangedEvent.parse(payload)),
      [SHOWROOM_LINKED]: (payload) =>
        marketIngestion.showroomLinked(showroomLinkedEvent.parse(payload).showroomId),
      [PLACE_RENAMED]: (payload) =>
        marketIngestion.placeRenamed(placeRenamedEvent.parse(payload).rtoCode),
      [MORE_WATCHERS]: (payload) => wishlistService.offersChanged(moreWatchersEvent.parse(payload)),
      [PRICE_WANTED]: (payload) => wishlistService.priceWanted(priceWantedEvent.parse(payload)),
      [LOWER_PRICE]: (payload) => {
        const { payablePaise, previousPaise, ...event } = lowerPriceEvent.parse(payload);
        return notificationService.lowerPriceFound({
          ...event,
          payablePaise: paise(payablePaise),
          previousPaise: paise(previousPaise),
        });
      },
      [PRICE_REPORT_CHANGED]: async (payload) => {
        const { reportId } = reportChangedEvent.parse(payload);
        const change = await priceReportRepository.findChange(reportId);
        if (change) await notificationService.priceReportChanged(change);
      },
      [ENQUIRY_CREATED]: async (payload) => {
        const { enquiryId } = createdEvent.parse(payload);
        // First: it can be repeated, and doesn't depend on the email getting out.
        const lead = await leads.news(enquiryId);
        if (lead) {
          const staff = await staffOf(lead.branchId, lead.assignedTo);
          await dealerNews.newLead(staff, { ...lead, enquiryId });
        }
        await forwarding.handle(enquiryId);
      },
      [ENQUIRY_STATUS_CHANGED]: async (payload) => {
        const change = await enquiryRepository.findStatusChange(statusChangedEvent.parse(payload));
        if (!change) return;
        // Both can be repeated safely: a retry after a failed email adds no second notification.
        await notificationService.enquiryStatusChanged(change);
        await buyerEmail?.send(change);
      },
    },
    onDelivered: (event) => {
      metrics.count(JOBS, "Stored events handled", { kind: event.kind, result: "ok" });
    },
    onError: (error, event) => {
      metrics.count(JOBS, "Stored events handled", {
        kind: event?.kind ?? "none",
        result: "failed",
      });
      logger.warn({ err: error, event }, "delivering a stored event failed; it will be retried");
    },
  });
  // The worker delivers, and finds events by itself: here wake() does nothing from now on.
  if (!config.backgroundJobs) void outbox.stop();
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
  );
  const offerRecords = new PostgresOfferRecordRepository(database.pool);

  // Ports of the buyer's own tools: the offers for a shortlisted car are the complete rows of the Showrooms
  // page, and a comparison reads saved quotes as their owner does.
  const completeOffers: OfferSource = {
    find: async (purchase) => {
      try {
        const search = { ...purchase, radiusKm: NEARBY_RADIUS_KM, ranking: "price" as const };
        const { offers } = await showroomService.compare(search);
        return offers
          .filter((entry) => entry.evaluation.complete)
          .map(({ offer, evaluation }) => ({
            offerId: offer.id,
            payablePaise: evaluation.payable,
          }));
      } catch (error) {
        // No price or no showrooms there (yet): nothing to compare with.
        if (error instanceof DomainError) return [];
        throw error;
      }
    },
  };
  const wakeOutbox = () => {
    outbox.wake();
  };
  const wishlistService = new WishlistService(
    new PostgresWishlistRepository(database.pool),
    completeOffers,
    wakeOutbox,
    (error) => {
      logger.warn({ err: error }, "a shortlisted car's price wasn't found; it will be retried");
    },
  );
  const priceReportRepository = new PostgresPriceReportRepository(
    database.pool,
    config.quoteAge.hiddenAfterDays,
  );
  const quoteAuditService = new QuoteAuditService(fairPriceService, toFairPriceJson);
  const savedQuoteService = new SavedQuoteService(
    new PostgresSavedQuoteRepository(database.pool),
    {
      audit: async ({ lines, ...purchase }) => {
        const { audit, fairPrice } = await quoteAuditService.audit({
          ...purchase,
          lines: lines.map(({ code, amountPaise }) => ({ code, amount: paise(amountPaise) })),
        });
        return { ...toQuoteAuditJson(audit), fairPrice };
      },
    },
    clock,
  );
  const quoteRequestService = new QuoteRequestService(
    quoteRequests,
    {
      audit: async ({ charges, ...purchase }) => {
        try {
          const lines = charges.map((charge) => ({
            code: charge.code as QuoteLine["code"],
            amount: paise(charge.amountPaise),
          }));
          const { audit } = await quoteAuditService.audit({ ...purchase, lines });
          return toQuoteAuditJson(audit);
        } catch (error) {
          // We have no price for this car there (yet): the dealer's price stands by itself.
          if (error instanceof DomainError && error.status < 500) return null;
          throw error;
        }
      },
    },
    clock,
    wakeOutbox,
  );
  const ownedQuotes: OwnedQuoteReader = {
    read: async (userId, { quoteId, version }) => {
      const quote = await savedQuoteService.get(userId, quoteId, version);
      const { audit, lines, ...saved } = quote.version;
      const labels = new Map(audit.lines.map((line) => [line.code, line.label]));
      return {
        ...saved,
        quoteId,
        name: quote.name,
        variantName: quote.variantName,
        lines: lines.map((line) => ({ ...line, label: labels.get(line.code) ?? line.code })),
        missing: audit.missing,
      };
    },
  };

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

  const teamService = new TeamService(
    clerk ? new ClerkTeamDirectory(() => clerk.client) : null,
    new ActivityRoleLog(database.pool),
  );
  const onCall = new OnCall(logger, sender, {
    recipients: config.onCallEmails,
    environment: config.env,
  });
  const jobLog = new JobLog(database.pool);
  const alerts = new AlertMonitor({
    metrics,
    lateWork: () => jobLog.late(),
    jobs: () => outboxStore.stats(),
    sharedLimits: counter ? () => counter.check() : undefined,
    notify: onCall.notify,
    onError: (error) => {
      logger.error({ err: error }, "an alert could not be sent; the next check tries again");
    },
  });

  return {
    fairPriceService,
    priceRecordService: new PriceRecordService(priceRecords, clock),
    publishPrice: new PublishPrice(priceRecords, clock),
    insuranceService: new InsuranceService(insurance, clock),
    offerRecordService: new OfferRecordService(
      offerRecords,
      new OfferEntryCheck(showroomRepository, fairPriceService, auditLines, clock),
      config.quoteAge,
      clock,
    ),
    offerReviewService: new OfferReviewService(
      new PostgresOfferReviewRepository(database.pool, config.secondPerson),
      offerRecords,
      showroomRepository,
      fairPriceService,
      config.quoteAge.hiddenAfterDays,
      clock,
      // An approved quote alerts buyers who priced that car nearby (through the outbox).
      () => {
        outbox.wake();
      },
    ),
    ruleService: new RuleService(
      rules,
      {
        calculate: calculateFairPrice,
        listTaxRules: (place, date) => fairPriceRepository.listTaxRules(place, date),
        findInsuranceBand: (state, date) => fairPriceRepository.findInsuranceBand(state, date),
        listInsurance: (today) => insurance.listInsurance(today),
      },
      clock,
    ),
    teamService,
    jobLog,
    settleRoleChanges: () => teamService.settleInterrupted(),
    alerts,
    metricsSource: {
      token: config.metricsToken,
      metrics,
      jobs: () => outboxStore.stats(),
      pool: () => ({
        total: database.pool.totalCount,
        idle: database.pool.idleCount,
        waiting: database.pool.waitingCount,
      }),
    },
    activityService: new ActivityService(new PostgresActivityRepository(database.pool)),
    // The fair-price service is the quote audit's FairPriceSource (port → adapter).
    quoteAuditService,
    dealerService: new DealerService(dealers, wakeOutbox),
    inventoryService: new InventoryService(new PostgresInventoryRepository(database.pool)),
    quoteRequestService,
    leadService: new LeadService(leads, wakeOutbox),
    testDriveService: new TestDriveService(testDrives, clock, wakeOutbox),
    savedQuoteService,
    quoteComparisonService: new QuoteComparisonService(ownedQuotes, clock),
    priceReportService: new PriceReportService(priceReportRepository, wakeOutbox),
    wishlistService,
    marketTrendsService: new MarketTrendsService(
      new PostgresMarketReader(database.pool),
      config.market,
      clock,
    ),
    marketReviewService: new MarketReviewService(
      new PostgresMarketReviewRepository(database.pool, marketSources, config.secondPerson),
      wakeOutbox,
    ),
    purchaseReportService: new PurchaseReportService(
      new PostgresPurchaseReportRepository(database.pool, config.secondPerson, forgetPurchases),
      clock,
      wakeOutbox,
    ),
    showroomService,
    enquiryService,
    emailReports: {
      token: config.emailWebhookToken,
      emailBounced: async (enquiryId) => {
        await forwarding.emailBounced(enquiryId);
        outbox.wake();
      },
    },
    countAppError: () => {
      metrics.count(APP_ERRORS, "Pages that broke in a browser");
    },
    catalogueService: new CatalogueService(
      new PostgresCatalogueRepository(database.pool, findRuleProblems),
      clock,
    ),
    carPhotos: new CarPhotoService(new PostgresCarPhotoRepository(database.pool)),
    contactCheck: new ContactCheckService(
      new PostgresContactCheckRepository(database.pool, config.secondPerson),
      sender,
    ),
    catalogueImporter: new PostgresCatalogueImporter(database.pool, findRuleProblems),
    areaRepository: new PostgresAreaRepository(database.pool, config.quoteAge.hiddenAfterDays),
    overviewService: new OverviewService(
      new PostgresOverviewRepository(database.pool),
      config.quoteAge,
      (today) => rules.findGaps(today),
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
      wakeOutbox,
    ),
    verifier: clerk?.verifier ?? null,
    closedAccounts: personalData,
    outbox,
    limitStore,
    closeConnections: () => {
      counter?.close();
    },
    lookAtUncheckedPrices: (stop) => wishlistService.lookAtUnchecked(stop),
    reconcileMarket: async (stop) => {
      const found = await marketIngestion.reconcile(stop);
      if (found) {
        const help = "What the daily comparison of the market figures corrected";
        metrics.count(MARKET_CORRECTIONS, help, { kind: "missed" }, found.missed);
        metrics.count(MARKET_CORRECTIONS, help, { kind: "drifted" }, found.drifted);
      }
      return found;
    },
    finishClosedAccounts: () => personalData.finishClosedAccounts(),
    blankOldEnquiries: async () => {
      const keepDays = config.enquiryKeepDays;
      if (keepDays === null) return 0;
      const enquiries = await blankOldEnquiries(database.pool, keepDays);
      return enquiries + (await blankOldTestDrives(database.pool, keepDays));
    },
    checkDatabase: () => database.ping(),
    clock,
  };
}
