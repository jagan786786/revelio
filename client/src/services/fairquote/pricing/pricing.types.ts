import type { CarVariant } from "../catalogue/catalogue.types";

/**
 * How a charge behaves at the showroom:
 * - `fixed`    set by law or the manufacturer — same everywhere
 * - `range`    a market price (insurance) — shop around
 * - `optional` a dealer add-on — you can refuse it
 */
export type ChargeBucket = "fixed" | "range" | "optional";

export const OWNER_TYPES = ["individual", "individual_additional", "company"] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];

export type PaymentMode = "cash" | "loan";

export type PriceLine = {
  id: string;
  label: string;
  dealerAmount: number;
  /** What the line should cost; for a range, its low end. */
  fairAmount: number;
  /** For a range only: its high end. Anything up to it is a fair price. */
  fairHigh?: number;
  /** After an audit: what the server says is above fair (see overchargeFor). */
  overcharge?: number;
  bucket: ChargeBucket;
  source: string;
  explanation: string;
  whatToSay?: string;
};

export type FairPriceInput = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  payment: PaymentMode;
};

/** Who buys, where and how: with the car, everything a fair price depends on. */
export type Purchase = Omit<FairPriceInput, "variantId">;

export type FairPrice = FairPriceInput & {
  variant: CarVariant;
  fixedTotal: number;
  fairLow: number;
  fairHigh: number;
  insuranceLow: number;
  insuranceHigh: number;
  lines: PriceLine[];
  /** "Kondapur, Telangana"; missing until the API has answered. */
  place?: string;
  sourceNote: string;
};

export type ChargeBucketInfo = {
  id: ChargeBucket;
  title: string;
  shortLabel: string;
  description: string;
  source: string;
};

/** A share of the ex-showroom price (percent), or a fixed amount in rupees. */
export type RuleCharge = { kind: "percent"; percent: number } | { kind: "fixed"; rupees: number };
export type TaxRule = {
  id: number;
  jurisdiction: { level: "country" | "state" | "rto"; code: string };
  component: string;
  conditions: {
    priceMinRupees: number;
    priceMaxRupees: number | null;
    fuels: string[] | null;
    ownerType: string | null;
    paymentMode: string | null;
  };
  charge: RuleCharge;
  validFrom: string;
  validUntil: string | null;
  sourceReference: string;
  notes: string | null;
  replacesId: number | null;
  /** A newer version takes over from it. */
  replaced: boolean;
  /** Wins over the usual rules it overlaps, like a waiver. */
  isException: boolean;
  /** Added on this page, so it can be taken back. */
  added: boolean;
  /** Who published it; null = nobody has recorded that yet. */
  issuingAuthority: string | null;
  /** Who compared it with the authority's text, and when. */
  reviewedBy: string | null;
  reviewedAt: string | null;
};

/** A rule as buyers may read it. */
export type RuleInForce = Omit<
  TaxRule,
  "replacesId" | "replaced" | "added" | "notes" | "issuingAuthority" | "reviewedBy" | "reviewedAt"
>;
export type RulesInForce = {
  rules: RuleInForce[];
  insurance: { lowPercent: number; highPercent: number; source: string } | null;
};

export type BudgetMatch = {
  variant: CarVariant;
  fairLow: number;
  fairHigh: number;
  /** Only the low end of the range is within the budget. */
  partial: boolean;
  /** Since when the car has this ex-showroom price. */
  priceFrom: string;
};
export type BudgetMatches = { asOf: string; matches: BudgetMatch[] };
