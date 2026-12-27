import type { CarVariant } from "../catalogue/catalogue.types";
import type { QuoteCheck } from "../quote-audit/quote-audit.types";
import type { FairPrice, FairPriceInput, PriceLine, Purchase } from "../pricing/pricing.types";
import { cars, defaultVariantId, samplePincode, sampleQuoteLines } from "./sample-data";
import { roadTaxRate, telanganaRules } from "./telangana-rules";

/**
 * For tests only: a fair price and a quote worked out from the sample cars, without an API. The app
 * can't reach this folder (eslint.config.js), so nobody ever sees a made-up price.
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

/** A sample quote for a car, with typical dealer amounts on it. */
export function getQuoteForVariant(
  variantId: string = defaultVariantId,
  purchase: Partial<Purchase> = {},
): QuoteCheck {
  const fair = calculateFairPrice({ ...purchase, variantId });
  return { lines: fair.lines, fair };
}
export const getSampleQuote = (): QuoteCheck => getQuoteForVariant();
export { cars, defaultVariantId, samplePincode } from "./sample-data";
