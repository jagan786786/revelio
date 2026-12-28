/**
 * Every route in the API, in one place. To find the code behind a URL, find it here,
 * then open that feature's folder: routes/ → controllers/ → services/ → repositories/.
 *
 *   GET  /healthz                        health      liveness
 *   GET  /readyz                         health      readiness (database answers)
 *   GET  /metrics                        health      monitoring (needs METRICS_TOKEN)
 *   POST /v1/app-errors                  app-errors  the app: a page broke in a browser
 *   GET  /v1/me                          account     signed-in user and permissions
 *   GET  /v1/me/data                     account     a copy of everything held about me
 *   DELETE /v1/me                        account     close my account (soft delete + lock sign-in)
 *   GET  /v1/variants                    fair-price  cars we can price
 *   GET  /v1/cars                        fair-price  every car with a price here
 *   GET  /v1/fair-price                  fair-price  fair on-road breakdown
 *   POST /v1/admin/ex-showroom-prices    price-management  admin: publish a price
 *   GET  /v1/admin/ex-showroom-prices    price-management  admin: every published price
 *   POST /v1/admin/ex-showroom-prices/:priceId/correct   price-management  admin: fix a wrong price
 *   POST /v1/admin/ex-showroom-prices/:priceId/withdraw  price-management  admin: take one away
 *   POST /v1/quote-audits                quote-audit check a dealer quote line by line
 *   GET  /v1/showrooms                   showrooms   compare showrooms for a car near a pincode
 *   GET  /v1/showrooms/:showroomId       showrooms   one showroom: contact, hours, offers
 *   GET  /v1/showrooms/:showroomId/prices  showrooms  its quotes for one buyer, beside fair
 *   GET  /v1/nearby-showrooms            showrooms   every showroom near a pincode
 *   GET  /v1/showroom-offers/:offerId    showrooms   can the quote in an alert still be had?
 *   GET  /v1/coverage                    catalogue   where we have prices, for which cars
 *   GET  /v1/admin/showrooms             catalogue   admin: every showroom, active or not
 *   POST /v1/admin/showrooms             catalogue   admin: add a showroom
 *   PUT  /v1/admin/showrooms/:showroomId catalogue   admin: edit or deactivate a showroom
 *   POST /v1/admin/showrooms/:showroomId/email-check  catalogue  admin: send a code to its email
 *   POST /v1/admin/showrooms/:showroomId/email-check/confirm  catalogue  admin: the code
 *   POST /v1/admin/showrooms/:showroomId/whatsapp-check  catalogue  admin: how the number was checked
 *   GET  /v1/admin/variants              catalogue   admin: every car, offered or not
 *   POST /v1/admin/variants              catalogue   admin: add a car
 *   PUT  /v1/admin/variants/:variantId   catalogue   admin: edit or hide a car
 *   GET  /v1/variants/:variantId/photos  catalogue   every photo of a car's model
 *   GET  /v1/car-photos/:photoId         catalogue   one of them, the picture
 *   POST /v1/admin/variants/:variantId/photos   catalogue   admin: add a photo or a 360° view
 *   PUT  /v1/admin/car-photos/:photoId/first   catalogue   admin: show it first
 *   DELETE /v1/admin/car-photos/:photoId   catalogue   admin: take it down
 *   GET  /v1/admin/areas                 catalogue   admin: states, RTOs and pincodes
 *   POST /v1/admin/rtos                  catalogue   admin: add an RTO
 *   PUT  /v1/admin/rtos/:code            catalogue   admin: rename one, or set its city
 *   POST /v1/admin/pincodes              catalogue   admin: cover a new pincode
 *   PUT  /v1/admin/pincodes/:pincode     catalogue   admin: fix one
 *   GET  /v1/tax-rules                   tax-rules   today's tax rules for a state
 *   POST /v1/admin/tax-rules             tax-rules  admin: add a rule for a new case
 *   POST /v1/admin/states                tax-rules  admin: open a state
 *   GET  /v1/admin/tax-rules             tax-rules  admin: tax rules and insurance ranges
 *   POST /v1/admin/tax-rules/:id/preview tax-rules  admin: what a change would do
 *   POST /v1/admin/tax-rules/:id/replace tax-rules  admin: a new version from a date
 *   POST /v1/admin/tax-rules/:id/review  tax-rules  admin: compared with the authority's text
 *   POST /v1/admin/tax-rules/:id/undo    tax-rules  admin: take the latest version back
 *   POST /v1/admin/insurance-bands       insurance  admin: a new range from a date
 *   POST /v1/admin/insurance-bands/:id/undo  insurance  admin: take the latest range back
 *   GET  /v1/admin/team                  team        admin: who has which role
 *   POST /v1/admin/team                  team        admin: give someone a role
 *   PUT  /v1/admin/team/:userId          team        admin: change or remove it
 *   GET  /v1/admin/overview              overview    admin: what needs attention
 *   POST /v1/admin/showroom-offers       showrooms   admin: record a showroom's quote
 *   GET  /v1/admin/showroom-offers       showrooms   admin: every recorded quote
 *   GET  /v1/admin/showroom-offers/:offerId/reviews      showrooms   reviewer: decisions, evidence
 *   POST /v1/admin/showroom-offers/:offerId/reviews      showrooms   reviewer: approve or reject
 *   POST /v1/admin/showroom-offers/:offerId/correct      showrooms   admin: fix a wrong quote
 *   POST /v1/admin/showroom-offers/:offerId/withdraw     showrooms   admin: take one away
 *   POST /v1/admin/imports/ex-showroom-prices  price-management  admin: many prices from a file
 *   POST /v1/admin/imports/{cars,showrooms,pincodes}  catalogue  admin: many from a file
 *   POST /v1/admin/imports/showroom-offers  showrooms  admin: check or save many quotes
 *   GET  /v1/admin/activity              activity    admin: who changed what
 *   POST /v1/enquiries                   enquiries   contact a showroom (signed in)
 *   GET  /v1/enquiries                   enquiries   my enquiries (signed in)
 *   POST /v1/enquiries/:enquiryId/purchase  enquiries  did I buy it there? (signed in)
 *   GET  /v1/admin/enquiries             enquiries   admin: the inbox
 *   GET  /v1/admin/enquiries/:enquiryId  enquiries   admin: one with notes and history
 *   PATCH /v1/admin/enquiries/:enquiryId enquiries   admin: mark sent / closed, reopen
 *   POST /v1/admin/enquiries/:enquiryId/contact  enquiries  admin: a buyer's number (logged)
 *   POST /v1/admin/enquiries/:enquiryId/whatsapp-message  enquiries  admin: write it to the showroom
 *   POST /v1/admin/enquiries/:enquiryId/notes  enquiries  admin: add a note
 *   POST /v1/webhooks/brevo              enquiries   the email provider: an email came back
 *   PUT  /v1/price-checks                price-checks save a check (idempotent)
 *   GET  /v1/price-checks                price-checks my history
 *   DELETE /v1/price-checks              price-checks clear my history
 *   GET  /v1/notifications               notifications my notifications + unread count
 *   POST /v1/notifications/read          notifications mark read
 *   GET  /v1/me/notification-preferences notifications my settings
 *   PUT  /v1/me/notification-preferences notifications change them
 *   GET  /v1/budget-matches              fair-price  cars within an on-road budget
 *   GET  /v1/states                      catalogue   the states a buyer can choose
 *   GET  /v1/places                      catalogue   places by name, district or pincode
 *   GET  /v1/places/:pincode             catalogue   one place
 *   POST /v1/nearest-pincode             catalogue   the pincode closest to a point
 *   POST /v1/loan-estimates              finance     what a loan costs
 *   POST /v1/ownership-estimates         ownership-cost  what a car costs over five years
 *   POST /v1/saved-quotes                saved-quotes  save a dealer's quote
 *   GET  /v1/saved-quotes                saved-quotes  mine, a page at a time
 *   GET  /v1/saved-quotes/:quoteId       saved-quotes  one, at a version
 *   POST /v1/saved-quotes/:quoteId/versions  saved-quotes  its next version
 *   DELETE /v1/saved-quotes/:quoteId     saved-quotes  hide it with all its versions
 *   POST /v1/quote-comparisons           quote-comparison  two to four saved versions side by side
 *   POST /v1/price-reports               price-reports  report a wrong amount
 *   GET  /v1/price-reports               price-reports  mine, with their answers
 *   GET  /v1/admin/price-reports         price-reports  staff: all of them
 *   PATCH /v1/admin/price-reports/:reportId  price-reports  staff: look into it, or answer
 *   POST /v1/purchase-reports            purchase-reports  what I paid, with my consent
 *   GET  /v1/purchase-reports            purchase-reports  mine
 *   GET  /v1/purchase-reports/showrooms  purchase-reports  who sells this car
 *   POST /v1/purchase-reports/:reportId/withdraw  purchase-reports  take it back
 *   GET  /v1/admin/purchase-reports      purchase-reports  reviewer: all, with their evidence
 *   POST /v1/admin/purchase-reports/:reportId/decision  purchase-reports  reviewer: does it count?
 *   GET  /v1/market/trends               price-intelligence  one figure, month by month
 *   GET  /v1/market/cities               price-intelligence  where we have showrooms
 *   GET  /v1/market/insurance            price-intelligence  premiums for the same cover
 *   GET  /v1/market/dealer-accuracy      price-intelligence  final bills against accepted quotes
 *   GET  /v1/admin/market/reviews        price-intelligence  reviewer: prices far from the others
 *   POST /v1/admin/market/reviews/:reviewId/decision  price-intelligence  reviewer: does it count?
 *   GET  /v1/wishlist                    wishlist    my shortlisted cars
 *   GET  /v1/wishlist/:variantId         wishlist    is this car on it?
 *   PUT  /v1/wishlist/:variantId         wishlist    add or change one
 *   DELETE /v1/wishlist/:variantId       wishlist    take it off
 *   POST /v1/dealer-applications         dealers     apply as a dealer
 *   GET  /v1/dealer                      dealers     my dealership, and where I work
 *   POST /v1/dealer/memberships          dealers     join a branch with a code
 *   GET  /v1/dealer/showrooms            dealers     owner: showrooms to link
 *   POST /v1/dealer/branches             dealers     owner: ask for one
 *   GET  /v1/dealer/branches/:branchId/team  dealers  manager: who works here
 *   DELETE /v1/dealer/branches/:branchId/team/:membershipId  dealers  owner: take someone off
 *   POST /v1/dealer/branches/:branchId/invitations  dealers  owner: a code for someone
 *   DELETE /v1/dealer/branches/:branchId/invitations/:invitationId  dealers  owner
 *   GET  /v1/dealer/branches/:branchId/report  dealers  manager: the branch's numbers
 *   GET  /v1/admin/dealer-applications   dealers     admin: applications, with their evidence
 *   POST /v1/admin/dealer-applications/:dealerId/decision  dealers  admin: approve, reject, suspend
 *   POST /v1/admin/dealer-branches/:branchId/decision  dealers  admin: is this showroom theirs?
 *   GET  /v1/dealer/branches/:branchId/inventory  inventory  manager: stock of every car
 *   PUT  /v1/dealer/branches/:branchId/inventory/:variantId  inventory  manager: count one
 *   GET  /v1/quote-requests/branches     quote-requests  showrooms that can be asked
 *   POST /v1/quote-requests              quote-requests  ask up to five for a private price
 *   GET  /v1/quote-requests              quote-requests  mine, a page at a time
 *   GET  /v1/quote-requests/:requestId   quote-requests  one, with every price
 *   POST /v1/quote-requests/:requestId/cancel  quote-requests
 *   POST /v1/quote-requests/:requestId/select  quote-requests  choose one: consent and an enquiry
 *   GET  /v1/dealer/branches/:branchId/requests  quote-requests  dealer: what we were asked
 *   GET  /v1/dealer/requests/:requestId  quote-requests  dealer: one, our own prices only
 *   POST /v1/dealer/requests/:requestId/responses  quote-requests  dealer: a price, or its next version
 *   PUT  /v1/dealer/requests/:requestId/assignee  quote-requests  manager: who handles it
 *   GET  /v1/dealer/branches/:branchId/leads  enquiries  dealer: enquiries to our showroom
 *   GET  /v1/dealer/branches/:branchId/leads/export  enquiries  manager: as CSV (logged)
 *   GET  /v1/dealer/leads/:enquiryId     enquiries   dealer: one
 *   POST /v1/dealer/leads/:enquiryId/contact  enquiries  dealer: the buyer's number (logged)
 *   POST /v1/dealer/leads/:enquiryId/progress  enquiries  dealer: in touch, or sold
 *   PUT  /v1/dealer/leads/:enquiryId/assignee  enquiries  manager: who handles it
 *   GET  /v1/test-drive-slots            test-drives  free times near a pincode
 *   GET  /v1/test-drives                 test-drives  mine
 *   POST /v1/test-drives                 test-drives  take a time
 *   GET  /v1/test-drives/:testDriveId/slots  test-drives  times it can move to
 *   PATCH /v1/test-drives/:testDriveId   test-drives  cancel or move it
 *   GET  /v1/dealer/branches/:branchId/demo-cars  test-drives  manager
 *   POST /v1/dealer/branches/:branchId/demo-cars  test-drives  manager: add one
 *   DELETE /v1/dealer/branches/:branchId/demo-cars/:demoCarId  test-drives  manager
 *   POST /v1/dealer/branches/:branchId/slots  test-drives  manager: put times up
 *   DELETE /v1/dealer/branches/:branchId/slots/:slotId  test-drives  manager
 *   GET  /v1/dealer/branches/:branchId/appointments  test-drives  dealer: the calendar
 *   PATCH /v1/dealer/test-drives/:testDriveId  test-drives  dealer: cancel, done, no-show
 *   POST /v1/dealer/test-drives/:testDriveId/contact  test-drives  dealer: the number (logged)
 *   PUT  /v1/dealer/test-drives/:testDriveId/assignee  test-drives  manager: who handles it
 *
 * In development the server also logs this table at start-up (see server.ts).
 */
import type { FastifyInstance } from "fastify";
import { dealerFeature, type DealerDependencies } from "./features/dealers/index.js";
import { inventoryFeature, type InventoryDependencies } from "./features/inventory/index.js";
import {
  quoteRequestFeature,
  type QuoteRequestDependencies,
} from "./features/quote-requests/index.js";
import { testDriveFeature, type TestDriveDependencies } from "./features/test-drives/index.js";
import { activityFeature, type ActivityDependencies } from "./features/activity/index.js";
import { appErrorFeature, type AppErrorDependencies } from "./features/app-errors/index.js";
import { accountFeature, type AccountDependencies } from "./features/account/index.js";
import { catalogueFeature, type CatalogueDependencies } from "./features/catalogue/index.js";
import { fairPriceFeature, type FairPriceDependencies } from "./features/fair-price/index.js";
import { insuranceFeature, type InsuranceDependencies } from "./features/insurance/index.js";
import { taxRulesFeature, type TaxRulesDependencies } from "./features/tax-rules/index.js";
import {
  priceManagementFeature,
  type PriceManagementDependencies,
} from "./features/price-management/index.js";
import { healthFeature, type HealthDependencies } from "./features/health/index.js";
import {
  notificationFeature,
  type NotificationDependencies,
} from "./features/notifications/index.js";
import { priceCheckFeature, type PriceCheckDependencies } from "./features/price-checks/index.js";
import { enquiryFeature, type EnquiryDependencies } from "./features/enquiries/index.js";
import { overviewFeature, type OverviewDependencies } from "./features/overview/index.js";
import { quoteAuditFeature, type QuoteAuditDependencies } from "./features/quote-audit/index.js";
import { financeFeature } from "./features/finance/index.js";
import { ownershipCostFeature } from "./features/ownership-cost/index.js";
import {
  priceReportFeature,
  type PriceReportDependencies,
} from "./features/price-reports/index.js";
import {
  priceIntelligenceFeature,
  type PriceIntelligenceDependencies,
} from "./features/price-intelligence/index.js";
import {
  purchaseReportFeature,
  type PurchaseReportDependencies,
} from "./features/purchase-reports/index.js";
import {
  quoteComparisonFeature,
  type QuoteComparisonDependencies,
} from "./features/quote-comparison/index.js";
import { savedQuoteFeature, type SavedQuoteDependencies } from "./features/saved-quotes/index.js";
import { wishlistFeature, type WishlistDependencies } from "./features/wishlist/index.js";
import { teamFeature, type TeamDependencies } from "./features/team/index.js";
import { showroomFeature, type ShowroomDependencies } from "./features/showrooms/index.js";

/** Everything the features need. Built by container.ts, or by tests with fakes. */
export type RouteDependencies = HealthDependencies &
  AppErrorDependencies &
  AccountDependencies &
  FairPriceDependencies &
  PriceManagementDependencies &
  TaxRulesDependencies &
  InsuranceDependencies &
  QuoteAuditDependencies &
  ShowroomDependencies &
  EnquiryDependencies &
  CatalogueDependencies &
  PriceCheckDependencies &
  SavedQuoteDependencies &
  QuoteComparisonDependencies &
  PriceReportDependencies &
  PurchaseReportDependencies &
  PriceIntelligenceDependencies &
  WishlistDependencies &
  NotificationDependencies &
  ActivityDependencies &
  OverviewDependencies &
  TeamDependencies &
  DealerDependencies &
  InventoryDependencies &
  QuoteRequestDependencies &
  TestDriveDependencies;

/** Every feature, in the order its routes are mounted. A new feature is one line here. */
const features = [
  healthFeature,
  appErrorFeature,
  accountFeature,
  fairPriceFeature,
  priceManagementFeature,
  taxRulesFeature,
  insuranceFeature,
  quoteAuditFeature,
  showroomFeature,
  enquiryFeature,
  catalogueFeature,
  priceCheckFeature,
  savedQuoteFeature,
  quoteComparisonFeature,
  priceReportFeature,
  purchaseReportFeature,
  priceIntelligenceFeature,
  wishlistFeature,
  financeFeature,
  ownershipCostFeature,
  notificationFeature,
  activityFeature,
  overviewFeature,
  teamFeature,
  dealerFeature,
  inventoryFeature,
  quoteRequestFeature,
  testDriveFeature,
];

export function registerRoutes(app: FastifyInstance, deps: RouteDependencies): void {
  for (const feature of features) feature.register(app, deps);
}

/** All that a worker answers (worker.ts): is it alive, and its numbers. */
export type WorkerRouteDependencies = HealthDependencies;
export function registerWorkerRoutes(app: FastifyInstance, deps: WorkerRouteDependencies): void {
  healthFeature.register(app, deps);
}
