/**
 * MODELS: the shapes every page works with (cars, prices, showrooms, quote checks).
 * Plain types, no logic. Both the API client and the demo data produce these.
 */
export type CarVariant = {
  id: string;
  brand: string;
  model: string;
  variant: string;
  name: string;
  exShowroom: number;
};

/**
 * How a charge behaves at the showroom:
 * - `fixed`    set by law or the manufacturer — same everywhere
 * - `range`    a market price (insurance) — shop around
 * - `optional` a dealer add-on — you can refuse it
 */
export type ChargeBucket = "fixed" | "range" | "optional";

export type OwnerType = "individual" | "company";

export type PaymentMode = "cash" | "loan";

export type PriceLine = {
  id: string;
  label: string;
  dealerAmount: number;
  fairAmount: number;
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

export type FairPrice = FairPriceInput & {
  variant: CarVariant;
  fixedTotal: number;
  fairLow: number;
  fairHigh: number;
  insuranceLow: number;
  insuranceHigh: number;
  lines: PriceLine[];
  sourceNote: string;
};

/** A new manufacturer price an admin publishes (rupees, as typed). */
export type NewExShowroomPrice = {
  variantId: string;
  stateCode: string;
  amountRupees: number;
  effectiveFrom: string;
  source: string;
  sourceUrl: string | null;
};

/** What the API stored: the new price, and the one it closed, if any. */
export type PublishedExShowroomPrice = {
  id: number;
  variantId: string;
  stateCode: string;
  amountRupees: number;
  validFrom: string;
  supersededId: number | null;
};

export type QuoteCheck = {
  lines: PriceLine[];
  fair: FairPrice;
};

export type QuoteSummary = {
  dealerTotal: number;
  /** Sum of every amount above the fair figure, line by line. */
  overcharge: number;
  flaggedLines: PriceLine[];
};

export type ShowroomHighlight = { label: string; tone: "positive" | "negative" | "neutral" };

export type ShowroomConfidence = "verified" | "estimated";

export type Showroom = {
  id: string;
  name: string;
  area: string;
  distanceKm: number;
  effectivePrice: number;
  confidence: ShowroomConfidence;
  verifiedDaysAgo?: number;
  highlights: ShowroomHighlight[];
  history: { label: string; amount: number }[];
};

export type ShowroomComparison = {
  variant: CarVariant;
  radiusKm: number;
  showrooms: Showroom[];
  sourceNote: string;
};

export type ChargeBucketInfo = {
  id: ChargeBucket;
  title: string;
  shortLabel: string;
  description: string;
  source: string;
};
