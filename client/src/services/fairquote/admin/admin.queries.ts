import { paged } from "../http/paged";
import { priceReports } from "../price-reports/price-reports.service";
import type { ReportStatus } from "../price-reports/price-reports.types";
import { market } from "../market/market.service";
import type { MarketReviewStatus } from "../market/market.types";
import { purchaseReports } from "../purchase-reports/purchase-reports.service";
import type { PurchaseReportStatus } from "../purchase-reports/purchase-reports.types";
import { listAdminShowrooms } from "../catalogue/catalogue.service";
import { listInbox } from "../enquiries/enquiries.service";
import { adminTools } from "./admin.service";
import type { ActivityEntity, InboxQuery, Page, QuoteQuery } from "./admin.types";
import { queryOptions } from "@tanstack/react-query";

/** Server state of the admin screens: one `queryOptions` per read, all under one key. */

const admin = ["fairquote", "admin"] as const;
/** Invalidate one of these after a change; every list under it is read again. */
export const adminKeys = {
  all: admin,
  overview: [...admin, "overview"] as const,
  prices: [...admin, "prices"] as const,
  quotes: [...admin, "quotes"] as const,
  enquiries: [...admin, "enquiries"] as const,
  showrooms: [...admin, "showrooms"] as const,
  cars: [...admin, "cars"] as const,
  areas: [...admin, "areas"] as const,
  rules: [...admin, "rules"] as const,
  team: [...admin, "team"] as const,
  priceReports: [...admin, "price-reports"] as const,
  marketReviews: [...admin, "market-reviews"] as const,
  purchases: [...admin, "purchases"] as const,
  activity: [...admin, "activity"] as const,
};

/** Re-checked every minute, so the menu's count of waiting enquiries keeps up. */
export const overviewQuery = () =>
  queryOptions({
    queryKey: adminKeys.overview,
    queryFn: () => adminTools().getOverview(),
    refetchInterval: 60_000,
  });

export const adminPricesQuery = (variantId: string | null) =>
  paged([...adminKeys.prices, variantId], (after: number | null) =>
    adminTools().listPrices(variantId, after),
  );

export const adminQuotesQuery = (query: QuoteQuery) =>
  paged([...adminKeys.quotes, "list", query], (after: number | null) =>
    adminTools().listQuotes(query, after),
  );

/** Decisions on one quote, with the evidence: reviewers only. */
export const quoteReviewsQuery = (id: number) =>
  queryOptions({
    queryKey: [...adminKeys.quotes, "reviews", id],
    queryFn: () => adminTools().listQuoteReviews(id),
  });

export const adminInboxQuery = (query: InboxQuery) =>
  paged([...adminKeys.enquiries, "list", query], async (after: string | null) => {
    const { enquiries, nextAfter } = await listInbox(query, after);
    return { items: enquiries, nextAfter };
  });

export const enquiryDetailQuery = (id: string) =>
  queryOptions({
    queryKey: [...adminKeys.enquiries, "detail", id],
    queryFn: () => adminTools().getEnquiryDetail(id),
  });

/** Every showroom, listed for buyers or not. */
export const adminShowroomsQuery = () =>
  queryOptions({ queryKey: adminKeys.showrooms, queryFn: listAdminShowrooms });

export const adminCarsQuery = () =>
  queryOptions({ queryKey: adminKeys.cars, queryFn: () => adminTools().listCars() });

export const areasQuery = () =>
  queryOptions({ queryKey: adminKeys.areas, queryFn: () => adminTools().listAreas() });

export const rulesQuery = () =>
  queryOptions({ queryKey: adminKeys.rules, queryFn: () => adminTools().listRules() });

export const teamQuery = () =>
  queryOptions({ queryKey: adminKeys.team, queryFn: () => adminTools().listTeam() });

export const activityQuery = (entity: ActivityEntity | null) =>
  paged([...adminKeys.activity, entity], (after: number | null) =>
    adminTools().listActivity(entity, after),
  );

export const staffReportsQuery = (status: ReportStatus | null) =>
  paged([...adminKeys.priceReports, status], async (after: string | null) => {
    const { reports, nextAfter } = await priceReports().listReports(status, after);
    return { items: reports, nextAfter };
  });

export const marketReviewsQuery = (status: MarketReviewStatus | null) =>
  paged([...adminKeys.marketReviews, status], (after: string | null) =>
    market().listMarketReviews(status, after),
  );

export const purchaseReviewsQuery = (status: PurchaseReportStatus | null) =>
  paged([...adminKeys.purchases, status], (after: string | null) =>
    purchaseReports().listPurchases(status, after),
  );
