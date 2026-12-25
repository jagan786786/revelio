/**
 * ENGINE (pure): what a look at today's offers means for a shortlisted car: its lowest price now,
 * and whether that is news.
 *
 * News is an offer that wasn't there at the last look and is below what the buyer could get without
 * it. The price we remembered isn't always that: its offer may have been withdrawn or ended since.
 */
import type { Offered, PriceMemory } from "../models/wishlist.model.js";

export type PriceNews = { offer: Offered; previousPaise: number };
export type Look = {
  lowest: Offered | null;
  /** Every offer there was, for the next look. */
  seen: number[];
  news: PriceNews | null;
};

/** `offers`: the complete ones a buyer sees now, lowest first. */
export function look(memory: PriceMemory, offers: Offered[]): Look {
  const { lowest: before, seen: known, replacement } = memory;
  const lowest = offers[0] ?? null;
  const seen = offers.map((offer) => offer.offerId);
  // The first look: from here on a lower one is news.
  if (known === null) return { lowest, seen, news: null };

  const stillThere = offers.find((offer) => offer.offerId === before?.offerId);
  // The showroom's next quote waits for approval: until then its last price is what we go by.
  if (before && !stillThere && replacement === "waiting") {
    if (!lowest || lowest.payablePaise >= before.payablePaise) {
      return { lowest: before, seen, news: null };
    }
  }
  const compareWith =
    stillThere ??
    (replacement === "none" ? null : before) ??
    offers.find((offer) => known.includes(offer.offerId)) ??
    null;
  const isNews =
    lowest !== null &&
    compareWith !== null &&
    !known.includes(lowest.offerId) &&
    lowest.payablePaise < compareWith.payablePaise;
  return {
    lowest,
    seen,
    news: isNews ? { offer: lowest, previousPaise: compareWith.payablePaise } : null,
  };
}
