/**
 * SERVICE: what pages call. Picks the data source: the API client or the demo data. With the API configured (see `config.ts`), fair prices and the
 * variant list come from the FairQuote API; otherwise from the demo data. Showroom
 * comparisons are still demo data until the API serves them.
 */
import { getToken } from "@clerk/nextjs";

import { apiBaseUrl } from "./config";
import { createLiveApi, type ApiMe } from "./api-client";
import { cars, defaultVariantId, showrooms } from "./demo/demo-data";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "./demo/demo-pricing";
import type {
  CarVariant,
  FairPrice,
  FairPriceInput,
  QuoteCheck,
  Showroom,
  ShowroomComparison,
} from "./models";

export const PINCODE_PATTERN = /^\d{6}$/;

const liveApi = apiBaseUrl
  ? createLiveApi(apiBaseUrl, undefined, () => getToken().catch(() => null))
  : null;

/** The signed-in buyer as the API sees them; null when no API is configured. */
export async function getApiMe(): Promise<ApiMe | null> {
  return liveApi ? liveApi.getMe() : null;
}

export async function getFairPrice(input: FairPriceInput): Promise<FairPrice> {
  if (!PINCODE_PATTERN.test(input.pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return liveApi ? liveApi.getFairPrice(input) : calculateFairPrice(input);
}

/** The cars the calculator offers: the API's catalogue when live, the demo cars otherwise. */
export async function listVariants(): Promise<CarVariant[]> {
  return liveApi ? liveApi.listVariants() : cars;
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
  // Each sample showroom keeps its markup over the Thar's fair price and applies it to the
  // chosen car, scaled to the car's price, so no showroom ever lands below the fair price.
  const baseVariant = defaultFairPriceInput.variantId;
  const baseFair = calculateFairPrice({ variantId: baseVariant }).fairLow;
  const fair = calculateFairPrice({ variantId }).fairLow;
  const scale = findVariant(variantId).exShowroom / findVariant(baseVariant).exShowroom;
  return showrooms
    .filter((showroom) => showroom.distanceKm <= radiusKm)
    .map((showroom) => ({
      ...showroom,
      effectivePrice: fair + Math.round(Math.max(showroom.effectivePrice - baseFair, 0) * scale),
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
