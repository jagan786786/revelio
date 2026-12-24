import type { Showroom } from "./showrooms.types";

/**
 * Comparing showrooms by what the buyer pays. A quote that leaves charges out isn't comparable,
 * however low it looks, so only complete ones can be the lowest or the highest.
 */

export function lowestPriced(showrooms: readonly Showroom[]): Showroom | null {
  return pick(showrooms, (a, b) => a.price < b.price);
}

export function highestPriced(showrooms: readonly Showroom[]): Showroom | null {
  return pick(showrooms, (a, b) => a.price > b.price);
}

function pick(showrooms: readonly Showroom[], better: (a: Showroom, b: Showroom) => boolean) {
  return showrooms
    .filter((showroom) => showroom.complete)
    .reduce<Showroom | null>((best, one) => (!best || better(one, best) ? one : best), null);
}
