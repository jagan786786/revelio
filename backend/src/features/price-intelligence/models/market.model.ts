/** MODEL: what is counted, what is worked out from it, and what is shown. Integer paise and days. */
import type { InsuranceDetails } from "../../../shared/domain/insurance-package.js";
import type { MarketSourceRef, MarketSourceType } from "../../../shared/domain/market-source.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { IsoDate } from "../../../shared/utils/types.js";

/** Why an observation counts, or doesn't. */
export type Quality =
  | "eligible"
  | "unreviewed"
  | "rejected"
  | "withdrawn"
  /** A charge every buyer pays is missing: its total is too low to compare. */
  | "incomplete"
  /** We have no price for that car and day, so can't tell whether it is complete. */
  | "unpriced"
  /** A reviewer took it out of the figures. */
  | "excluded";

/** A purchase compared with the quote it came from. */
export type QuoteMatch =
  | "matched"
  | "changed_package"
  | "later_quote"
  /** The buyer typed it in, and nobody saw that it was this showroom's. */
  | "unconfirmed_quote";

export type Observation = MarketSourceRef & {
  version: number;
  quality: Quality;
  /** Fixed when it was first recorded (repositories/projection.ts). */
  rtoCode: string;
  city: string;
  dealerId: string | null;
  dealerCertain: boolean;
  showroomId: string;
  variantId: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  observedOn: IsoDate;
  /** Null once a buyer takes their contribution back: the amounts go with it. */
  payablePaise: number | null;
  /** Null = the quote doesn't say, which isn't ₹0. */
  cashDiscountPaise: number | null;
  benefits: { kind: string; valuePaise: number; conditional: boolean }[];
  waitingDays: number | null;
  deliveryDays: number | null;
  insurancePaise: number | null;
  insurancePackage: string | null;
  quotedPaise: number | null;
  quoteMatch: QuoteMatch | null;
};

/** Where it was, and whose. */
export type Origin = Pick<Observation, "rtoCode" | "city" | "dealerId" | "dealerCertain">;

/** An observation that counts, with whose showroom it was: two of one dealer aren't independent. */
export type Counted = Omit<
  Observation,
  keyof Origin | "quality" | "version" | "benefits" | "quotedPaise" | "quoteMatch" | "payablePaise"
> & { city: string; payablePaise: number; dealer: string };

export const METRICS = ["payable", "discount", "waiting_days", "paid", "delivery_days"] as const;
export type Metric = (typeof METRICS)[number];
export const METRIC_UNITS: Readonly<Record<Metric, "paise" | "days">> = {
  payable: "paise",
  discount: "paise",
  waiting_days: "days",
  paid: "paise",
  delivery_days: "days",
};
/** Only these depend on who buys and how they pay; the others are over every purchase. */
export const BY_PURCHASE: readonly Metric[] = ["payable", "paid"];

/** "2026-12": a calendar month in India. */
export type Month = string;
/** What is worked out together: every figure of one car in one city in one month. */
export type MonthKey = { city: string; variantId: string; month: Month };

export type Figure = {
  metric: Metric;
  ownerType: OwnerType | "any";
  paymentMode: PaymentMode | "any";
  /** Null when nothing counts. */
  median: number | null;
  sampleSize: number;
  dealerCount: number;
};
export type StoredFigure = Figure & { month: Month; refreshedAt: Date };

export type TrendQuery = {
  city: string;
  variantId: string;
  metric: Metric;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  from: Month;
  to: Month;
};
export type TrendPeriod = {
  month: Month;
  /** The month isn't over: it can still change a lot. */
  inProgress: boolean;
} & (
  | { coverage: "published"; value: number; observations: number; dealers: number }
  /** Too few showrooms, or none. How many is never said. */
  | { coverage: "insufficient"; value: null; observations: null; dealers: null }
);
export type Trend = {
  query: TrendQuery;
  minDealers: number;
  /** When the shown figures were last worked out; null when none is shown. */
  asOf: Date | null;
  periods: TrendPeriod[];
};

export type City = { id: string; name: string; stateName: string };

export type InsuranceGroup = {
  details: InsuranceDetails;
  low: number;
  high: number;
  observations: number;
  dealers: number;
};
export type InsuranceComparison = {
  since: IsoDate;
  minDealers: number;
  groups: InsuranceGroup[];
  /** Some premiums can't be compared: their quote doesn't say what is covered. */
  missingDetails: boolean;
};

export type AccuracyRow = {
  dealer: string;
  dealerName: string;
  paidPaise: number;
  quotedPaise: number;
  match: QuoteMatch;
};
export type DealerAccuracy = {
  dealerName: string;
  medianDifference: number;
  matched: number;
  excluded: { changedPackage: number; laterQuote: number; unconfirmedQuote: number };
};

export const REVIEW_STATUSES = ["open", "kept", "excluded"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type Flag = { value: number; baseline: number; baselineCount: number; deviationBps: number };
export type MarketReview = Flag & {
  id: string;
  sourceType: MarketSourceType;
  sourceId: string;
  status: ReviewStatus;
  reason: string | null;
  decidedAt: Date | null;
  version: number;
  createdAt: Date;
  cityName: string;
  showroomName: string;
  variantName: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  observedOn: IsoDate;
};
export type ReviewDecision = {
  id: string;
  expectedVersion: number;
  decision: "keep" | "exclude";
  reason: string;
  by: string;
};

/** How much evidence a public figure needs, and when a price looks odd. Settings (config/env.ts). */
export type MarketPolicy = {
  minDealers: number;
  minMatchedPurchases: number;
  unusualBps: number;
};
/** Goes up when a calculation changes; the daily comparison then rewrites every month. */
export const POLICY_VERSION = 1;
