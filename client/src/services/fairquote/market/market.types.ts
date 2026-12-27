import type { OwnerType, PaymentMode } from "../pricing/pricing.types";

/** What can be followed month by month. Quoted and paid prices are never one figure. */
export const MARKET_METRICS = [
  "payable",
  "discount",
  "waiting_days",
  "paid",
  "delivery_days",
] as const;
export type MarketMetric = (typeof MARKET_METRICS)[number];
export type MetricUnit = "rupees" | "days";

export type MarketCity = { id: string; name: string; stateName: string };

/** Months as "2026-12". */
export type TrendParams = {
  city: string;
  variantId: string;
  ownerType: OwnerType;
  payment: PaymentMode;
  metric: MarketMetric;
  from: string;
  to: string;
};

/** `value` null: not enough showrooms behind it, which isn't zero. We aren't told how many. */
export type TrendPeriod = {
  month: string;
  /** The month isn't over yet. */
  inProgress: boolean;
  value: number | null;
  observations: number | null;
  dealers: number | null;
};
export type MarketTrend = {
  unit: MetricUnit;
  /** False: this figure is over every kind of buyer and payment. */
  byPurchase: boolean;
  minDealers: number;
  asOf: string | null;
  periods: TrendPeriod[];
};

export const INSURANCE_COVERS = ["comprehensive", "third_party"] as const;
export type InsuranceCover = (typeof INSURANCE_COVERS)[number];
export const INSURANCE_ADD_ONS = [
  "zero_depreciation",
  "engine_protection",
  "return_to_invoice",
  "consumables",
  "roadside_assistance",
  "key_loss",
  "tyre_protection",
  "no_claim_bonus",
] as const;
export type InsuranceAddOn = (typeof INSURANCE_ADD_ONS)[number];
export type InsuranceDetails = { cover: InsuranceCover; years: number; addOns: InsuranceAddOn[] };

export type InsuranceComparison = {
  since: string;
  minDealers: number;
  /** Some quotes don't say what their insurance covers, so they are left out. */
  missingDetails: boolean;
  groups: (InsuranceDetails & {
    low: number;
    high: number;
    observations: number;
    dealers: number;
  })[];
};

export type DealerAccuracy = {
  since: string;
  minMatched: number;
  dealers: {
    dealerName: string;
    medianDifference: number;
    matched: number;
    excluded: { changedPackage: number; laterQuote: number; unconfirmedQuote: number };
  }[];
};

export const MARKET_REVIEW_STATUSES = ["open", "kept", "excluded"] as const;
export type MarketReviewStatus = (typeof MARKET_REVIEW_STATUSES)[number];
/** A price far from the others. Rupees. */
export type MarketReview = {
  id: string;
  sourceType: "showroom_offer" | "purchase_report";
  sourceId: string;
  value: number;
  baseline: number;
  baselineCount: number;
  /** Above the usual price; negative = below it. */
  deviationPercent: number;
  status: MarketReviewStatus;
  reason: string | null;
  version: number;
  createdAt: string;
  cityName: string;
  showroomName: string;
  variantName: string;
  ownerType: OwnerType;
  payment: PaymentMode;
  observedOn: string;
};
export type MarketDecision = {
  expectedVersion: number;
  decision: "keep" | "exclude";
  reason: string;
};
