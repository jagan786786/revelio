import type { CarVariant } from "../catalogue/catalogue.types";
import type { ChargeBucket, FairPrice, FairPriceInput, PriceLine } from "../pricing/pricing.types";
import type { QuoteSummary } from "../quote-audit/quote-audit.types";
import { cars, defaultVariantId, samplePincode, sampleQuoteLines } from "./demo-data";
import { roadTaxRate, telanganaRules } from "./telangana-rules";

/**
 * DEMO: the fair-price calculation run in the browser on demo data, with the same
 * Telangana rules as the API. Used when no API is configured.
 */

/** Dealer amounts on the sample proforma, scaled to other cars by ex-showroom price. */
const SAMPLE_DEALER_EXTRAS = { insurance: 101_000, accessories: 13_200, handling: 8_000 } as const;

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
  const rules = telanganaRules;
  const loan = resolved.payment === "loan";

  const fixed = {
    "ex-showroom": exShowroom,
    "road-tax": Math.round(exShowroom * roadTaxRate(exShowroom, resolved.ownerType)),
    "road-safety-cess": rules.roadSafetyCess,
    registration: rules.registration,
    hsrp: rules.hsrp,
    "smart-card": rules.smartCard,
    tcs: exShowroom > rules.tcsAbove ? Math.round(exShowroom * rules.tcsRate) : 0,
    hypothecation: loan ? rules.hypothecation : 0,
  } satisfies Record<string, number>;

  const fixedTotal = Object.values(fixed).reduce((sum, amount) => sum + amount, 0);
  const insuranceLow = Math.round(exShowroom * rules.insuranceLow);
  const insuranceHigh = Math.round(exShowroom * rules.insuranceHigh);
  const scale = exShowroom / findVariant(defaultVariantId).exShowroom;

  const lines: PriceLine[] = sampleQuoteLines.map((line) => {
    if (line.id in fixed) {
      const amount = fixed[line.id as keyof typeof fixed];
      const label =
        line.id === "road-tax"
          ? `Road tax (${String(Math.round(roadTaxRate(exShowroom, resolved.ownerType) * 100))}%)`
          : line.label;
      return { ...line, label, fairAmount: amount, dealerAmount: amount };
    }
    if (line.id === "insurance") {
      return {
        ...line,
        fairAmount: insuranceLow,
        fairHigh: insuranceHigh,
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
    sourceNote: "Calculated · Telangana rules",
  };
}

/** Tolerance below which a difference is treated as rounding, not an overcharge. */
const OVERCHARGE_TOLERANCE = 500;

/**
 * How much of a line is above fair, by the API's own rule: anywhere in a range is fair, and only
 * what is over its high end counts. After an audit, the server's figure is used as it is.
 */
export function overchargeFor(line: PriceLine): number {
  if (line.overcharge !== undefined) return line.overcharge;
  const difference = line.dealerAmount - (line.fairHigh ?? line.fairAmount);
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
