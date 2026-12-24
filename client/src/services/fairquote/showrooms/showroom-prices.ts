import type { PriceRange, Showroom } from "./showrooms.types";

/**
 * Comparing showrooms by what the buyer pays. A quote that leaves charges out isn't comparable,
 * however low it looks, so only complete ones can be the lowest or the highest.
 * The range is the API's own: a page of the list can't know what is beyond it.
 */

export function lowestPriced(showrooms: readonly Showroom[]): Showroom | null {
  return showrooms
    .filter((showroom) => showroom.complete)
    .reduce<Showroom | null>((best, one) => (!best || one.price < best.price ? one : best), null);
}

/** The range over a list that holds every showroom there is (the demo's). */
export function priceRangeOf(showrooms: readonly Showroom[]): PriceRange | null {
  const prices = showrooms.filter((showroom) => showroom.complete).map(({ price }) => price);
  if (prices.length === 0) return null;
  return {
    completeQuotes: prices.length,
    lowest: Math.min(...prices),
    highest: Math.max(...prices),
  };
}
