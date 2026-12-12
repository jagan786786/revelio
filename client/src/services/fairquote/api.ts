/**
 * Async service layer. Each function mirrors the shape of a future API call so the UI
 * never needs to change when the mock data is replaced with real endpoints.
 */
import { defaultVariantId, showrooms } from "./mock-data";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "./pricing";
import type { FairPrice, FairPriceInput, QuoteCheck, Showroom, ShowroomComparison } from "./types";

export const PINCODE_PATTERN = /^\d{6}$/;

export async function getFairPrice(input: FairPriceInput): Promise<FairPrice> {
  if (!PINCODE_PATTERN.test(input.pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return calculateFairPrice(input);
}

/**
 * A quote for the chosen car, pre-filled with typical Hyderabad dealer amounts. The buyer
 * replaces them with the numbers on their own dealer's paper before comparing.
 */
export function getQuoteForVariant(variantId: string = defaultVariantId): QuoteCheck {
  const fair = calculateFairPrice({ variantId });
  return { lines: fair.lines, fair };
}

/** The sample quote used on the home page and in the demo negotiation pack. */
export const getSampleQuote = (): QuoteCheck => getQuoteForVariant(defaultVariantId);

/** Showrooms within `radiusKm`, priced for the chosen variant, cheapest first. */
export function rankShowrooms(variantId: string, radiusKm = 20): Showroom[] {
  const variant = findVariant(variantId);
  const scale = variant.exShowroom / findVariant(defaultFairPriceInput.variantId).exShowroom;
  return showrooms
    .filter((showroom) => showroom.distanceKm <= radiusKm)
    .map((showroom) => ({
      ...showroom,
      effectivePrice: Math.round(showroom.effectivePrice * scale),
    }))
    .sort((left, right) => left.effectivePrice - right.effectivePrice);
}

export async function getShowroomComparison({
  variantId = defaultFairPriceInput.variantId,
  radiusKm = 20,
}: {
  variantId?: string;
  radiusKm?: number;
} = {}): Promise<ShowroomComparison> {
  return {
    variant: findVariant(variantId),
    radiusKm,
    showrooms: rankShowrooms(variantId, radiusKm),
    sourceNote: "Showroom quotes · updated today",
  };
}
