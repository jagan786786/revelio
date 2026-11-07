import { cars, defaultVariantId, sampleQuoteLines, samplePincode } from "./mock-data";
import type {
  CarVariant,
  ChargeBucket,
  FairPrice,
  FairPriceInput,
  PriceLine,
  QuoteSummary,
} from "./types";

/** Telangana rates used by the demo calculation. */
export const TELANGANA_RATES = {
  roadTax: 0.15,
  registration: 0.0075,
  tcs: 0.01,
  tcsThreshold: 1_000_000,
  hypothecation: 1_500,
  insuranceLow: 0.0249,
  insuranceHigh: 0.0289,
} as const;

/** Dealer amounts on the sample proforma, scaled to other cars by ex-showroom price. */
const SAMPLE_DEALER_EXTRAS = { insurance: 55_200, accessories: 13_200, handling: 8_000 } as const;

export const defaultFairPriceInput: FairPriceInput = {
  variantId: defaultVariantId,
  pincode: samplePincode,
  ownerType: "individual",
  payment: "loan",
};

export function findVariant(variantId: string): CarVariant {
  return cars.find((car) => car.id === variantId) ?? cars[0]!;
}

export function calculateFairPrice(input: Partial<FairPriceInput> = {}): FairPrice {
  const resolved = { ...defaultFairPriceInput, ...input };
  const variant = findVariant(resolved.variantId);
  const exShowroom = variant.exShowroom;
  const rates = TELANGANA_RATES;

  const fixed = {
    "ex-showroom": exShowroom,
    "road-tax": Math.round(exShowroom * rates.roadTax),
    registration: Math.round(exShowroom * rates.registration),
    tcs: exShowroom > rates.tcsThreshold ? Math.round(exShowroom * rates.tcs) : 0,
    hypothecation: resolved.payment === "loan" ? rates.hypothecation : 0,
  } satisfies Record<string, number>;

  const fixedTotal = Object.values(fixed).reduce((sum, amount) => sum + amount, 0);
  const insuranceLow = Math.round(exShowroom * rates.insuranceLow);
  const insuranceHigh = Math.round(exShowroom * rates.insuranceHigh);
  const scale = exShowroom / findVariant(defaultVariantId).exShowroom;

  const lines: PriceLine[] = sampleQuoteLines.map((line) => {
    if (line.id in fixed) {
      const amount = fixed[line.id as keyof typeof fixed];
      return { ...line, fairAmount: amount, dealerAmount: amount };
    }
    if (line.id === "insurance") {
      return {
        ...line,
        fairAmount: insuranceLow,
        dealerAmount: Math.round(SAMPLE_DEALER_EXTRAS.insurance * scale),
      };
    }
    if (line.id === "accessories" || line.id === "handling") {
      return { ...line, dealerAmount: Math.round(SAMPLE_DEALER_EXTRAS[line.id] * scale) };
    }
    return { ...line };
  });

  return {
    ...resolved,
    variant,
    fixedTotal,
    fairLow: fixedTotal + insuranceLow,
    fairHigh: fixedTotal + insuranceHigh,
    insuranceLow,
    insuranceHigh,
    lines,
    sourceNote: "Calculated · Telangana rules · today",
  };
}

/** Tolerance below which a difference is treated as rounding, not an overcharge. */
const OVERCHARGE_TOLERANCE = 500;

export function overchargeFor(line: PriceLine): number {
  const difference = line.dealerAmount - line.fairAmount;
  return difference > OVERCHARGE_TOLERANCE ? difference : 0;
}

export function summarizeQuote(lines: PriceLine[]): QuoteSummary {
  const flaggedLines = lines.filter((line) => overchargeFor(line) > 0);
  return {
    dealerTotal: lines.reduce((sum, line) => sum + line.dealerAmount, 0),
    overcharge: flaggedLines.reduce((sum, line) => sum + overchargeFor(line), 0),
    flaggedLines,
  };
}

export const BUCKET_ORDER: ChargeBucket[] = ["fixed", "range", "optional"];

/** Lines grouped by bucket in display order; empty buckets are dropped. */
export function groupByBucket(lines: PriceLine[]) {
  return BUCKET_ORDER.map((bucket) => ({
    bucket,
    lines: lines.filter((line) => line.bucket === bucket),
  })).filter((group) => group.lines.length > 0);
}
