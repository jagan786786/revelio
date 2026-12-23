/**
 * Builds the whole app for HTTP tests with in-memory repositories and a fake sign-in,
 * wired exactly as container.ts wires production (same observers and ports).
 */
import { buildApp, type AppDependencies } from "../app.js";
import type { Principal, TokenVerifier } from "../shared/auth/token-verifier.js";
import { AccountService } from "../features/account/index.js";
import {
  FakeIdentityProvider,
  InMemoryPersonalDataStore,
} from "../features/account/testing/in-memory-personal-data-store.js";
import { CatalogueService } from "../features/catalogue/index.js";
import { InMemoryCatalogueRepository } from "../features/catalogue/testing/in-memory-catalogue-repository.js";
import { EnquiryService, type EnquiryNotifier } from "../features/enquiries/index.js";
import { InMemoryEnquiryRepository } from "../features/enquiries/testing/in-memory-enquiry-repository.js";
import { toFairPriceJson } from "../features/fair-price/index.js";
import { FairPriceService } from "../features/fair-price/services/fair-price.service.js";
import { InMemoryFairPriceRepository } from "../features/fair-price/testing/in-memory-repository.js";
import { NotificationService } from "../features/notifications/index.js";
import { InMemoryNotificationRepository } from "../features/notifications/testing/in-memory-notification-repository.js";
import { PriceCheckService } from "../features/price-checks/index.js";
import { InMemoryPriceCheckRepository } from "../features/price-checks/testing/in-memory-price-check-repository.js";
import { auditQuote, QuoteAuditService, type QuoteLine } from "../features/quote-audit/index.js";
import { ShowroomService } from "../features/showrooms/index.js";
import { InMemoryShowroomRepository } from "../features/showrooms/testing/in-memory-showroom-repository.js";

/** Accepts "admin-token", "user-token" and "other-token"; anything else is invalid. */
export const fakeVerifier: TokenVerifier = {
  verify: (token) => {
    const principals: Record<string, Principal> = {
      "admin-token": { userId: "user_admin", role: "admin", sessionId: "sess_admin" },
      "editor-token": { userId: "user_editor", role: "editor", sessionId: "sess_editor" },
      "support-token": { userId: "user_support", role: "support", sessionId: "sess_support" },
      "user-token": { userId: "user_buyer", role: "user", sessionId: "sess_buyer" },
      "other-token": { userId: "user_other", role: "user", sessionId: "sess_other" },
    };
    const principal = principals[token];
    return principal ? Promise.resolve(principal) : Promise.reject(new Error("bad signature"));
  },
};

/**
 * Stands in for services that are only SQL (admin lists, corrections): they are tested on real
 * Postgres (*.integration.test.ts). Here only their routes' access rules matter, and using one
 * by mistake fails loudly.
 */
const needsDatabase = (name: string) =>
  new Proxy(
    {},
    {
      get: () => {
        throw new Error(`${name} needs a database: test it in an integration test`);
      },
    },
  ) as never;

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

export async function createTestApp(
  overrides: Partial<AppDependencies> = {},
  config: Partial<AppDependencies["config"]> = {},
  now = new Date("2026-12-11T06:00:00Z"),
) {
  const clock = () => now;
  const repository = new InMemoryFairPriceRepository();
  const showrooms = new InMemoryShowroomRepository();
  const notifications = new InMemoryNotificationRepository({ "thar-lx-4wd-at": ["user_buyer"] });
  const notificationService = new NotificationService(notifications);
  const personalData = new InMemoryPersonalDataStore();
  const identity = new FakeIdentityProvider();
  const fairPrices = new FairPriceService(repository, clock);
  const showroomService = new ShowroomService(
    showrooms,
    fairPrices,
    (charges, fair) => auditQuote(charges as QuoteLine[], fair),
    clock,
    { offerPublished: (event) => notificationService.quotePublished(event) },
  );
  const notifier: EnquiryNotifier = {
    enquiryCreated: () => Promise.resolve(),
    enquiryStatusChanged: (change) => notificationService.enquiryStatusChanged(change),
  };
  const app = await buildApp({
    config: {
      env: "test",
      logLevel: "fatal",
      corsAllowedOrigins: ["https://fairquote.in"],
      trustedProxyHops: 0,
      rateLimitPerMinute: 100,
      rateLimitPerIpPerMinute: 1_000,
      adminAllowedCidrs: [],
      ...config,
    },
    fairPriceService: fairPrices,
    priceRecordService: needsDatabase("priceRecordService"),
    offerRecordService: needsDatabase("offerRecordService"),
    ruleService: needsDatabase("ruleService"),
    teamService: needsDatabase("teamService"),
    activityRepository: needsDatabase("activityRepository"),
    catalogueImporter: needsDatabase("catalogueImporter"),
    areaRepository: needsDatabase("areaRepository"),
    overviewRepository: needsDatabase("overviewRepository"),
    quoteAge: { oldAfterDays: 15, hiddenAfterDays: 45 },
    quoteAuditService: new QuoteAuditService(fairPrices, toFairPriceJson),
    showroomService,
    enquiryService: new EnquiryService(
      new InMemoryEnquiryRepository(showrooms.offers),
      showroomService,
      notifier,
    ),
    catalogueService: new CatalogueService(new InMemoryCatalogueRepository()),
    priceCheckService: new PriceCheckService(
      new InMemoryPriceCheckRepository({ "thar-lx-4wd-at": "Mahindra Thar LX 4WD AT" }),
    ),
    notificationService,
    accountService: new AccountService(personalData, identity, clock),
    verifier: fakeVerifier,
    closedAccounts: personalData,
    checkDatabase: () => Promise.resolve(),
    logger: false,
    clock,
    ...overrides,
  });
  return { app, repository, showrooms, notifications, personalData, identity };
}
