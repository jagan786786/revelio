/**
 * ENGINE (pure): what a look at today's offers means for a shortlisted car: its lowest price now,
 * and whether that is news.
 *
 * News is an offer that wasn't there at the last look and is below what the buyer could get without
 * it. Without it there are
 * - the other offers they know, and the ones that took the place of an offer they know;
 * - if it takes the place of an offer itself, that one: a showroom going from 14 to 15 isn't news,
 *   whatever the others ask. It says nothing about another showroom's offer.
 */
import type { Offered, PriceMemory } from "../models/wishlist.model.js";

export type PriceNews = { offer: Offered; previousPaise: number };
export type Look = {
  lowest: Offered | null;
  /** For the next look: the offers there are, and those that were replaced. */
  known: Offered[];
  news: PriceNews | null;
};

/** `offers`: the complete ones a buyer sees now, lowest first. */
export function look({ known, replacements }: PriceMemory, offers: Offered[]): Look {
  const lowest = offers[0] ?? null;
  // The first look: from here on a lower one is news.
  if (known === null) return { lowest, known: offers, news: null };

  const news = lowest && newsOf(lowest, known, replacements, offers);
  const gone = known.filter(({ offerId }) => !offers.some((offer) => offer.offerId === offerId));
  const replaced = gone.filter(({ offerId }) =>
    replacements.some(
      (one) =>
        one.offerId === offerId &&
        // While its successor waits for approval it is the price that one must beat, until the buyer
        // hears of another. After that it is kept because it comes back if its successor is withdrawn.
        (one.approved || news === null),
    ),
  );
  return { lowest, known: [...offers, ...replaced], news };
}

function newsOf(
  lowest: Offered,
  known: Offered[],
  replacements: PriceMemory["replacements"],
  offers: Offered[],
): PriceNews | null {
  const knows = (id: number) => known.some((offer) => offer.offerId === id);
  if (knows(lowest.offerId)) return null;
  const others = offers.filter(
    ({ offerId }) =>
      offerId !== lowest.offerId &&
      (knows(offerId) ||
        replacements.some((one) => one.nextOfferId === offerId && knows(one.offerId))),
  );
  const itReplaces = known.filter(({ offerId }) =>
    replacements.some((one) => one.offerId === offerId && one.nextOfferId === lowest.offerId),
  );
  const without = [...others, ...itReplaces].map((offer) => offer.payablePaise);
  if (without.length === 0) return null;
  const previousPaise = Math.min(...without);
  return lowest.payablePaise < previousPaise ? { offer: lowest, previousPaise } : null;
}
