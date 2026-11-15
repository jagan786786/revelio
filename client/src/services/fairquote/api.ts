/**
 * Async service layer. Each function mirrors the shape of a future API call so the UI
 * never needs to change when the mock data is replaced with real endpoints.
 */
import { sampleQuote, showrooms } from "./mock-data";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "./pricing";
import type { FairPrice, FairPriceInput, QuoteCheck, Showroom, ShowroomComparison } from "./types";

const simulateLatency = (milliseconds = 350) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export const PINCODE_PATTERN = /^\d{6}$/;

export async function getFairPrice(input: FairPriceInput): Promise<FairPrice> {
  await simulateLatency();
  if (!PINCODE_PATTERN.test(input.pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return calculateFairPrice(input);
}

export function getSampleQuote(): QuoteCheck {
  const fair = calculateFairPrice({ variantId: sampleQuote.variantId });
  return { fileName: sampleQuote.fileName, lines: fair.lines, fair };
}

/** Demo upload: any file returns the sample proforma, ready for the buyer to review. */
export async function uploadQuote(file: File): Promise<QuoteCheck> {
  await simulateLatency(1_600);
  return { ...getSampleQuote(), fileName: file.name };
}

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
  await simulateLatency();
  return {
    variant: findVariant(variantId),
    radiusKm,
    showrooms: rankShowrooms(variantId, radiusKm),
    sourceNote: "Showroom quotes · updated today",
  };
}
