/**
 * ENGINE (pure): order showrooms and mark the standouts.
 *
 * STRATEGY pattern: one comparator per ranking the buyer can choose. Ties always fall back
 * to distance, then id, so the order is stable between requests.
 */
import type {
  Badge,
  NearbyOffer,
  OfferEvaluation,
  RankedOffer,
  Ranking,
} from "../models/showroom.model.js";

type Evaluated = NearbyOffer & { evaluation: OfferEvaluation };
type Comparator = (a: Evaluated, b: Evaluated) => number;

const byDistance: Comparator = (a, b) => a.distanceKm - b.distanceKm;
/** By character code, as the query orders them (COLLATE "C"). */
const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const stable: Comparator = (a, b) => byDistance(a, b) || compareIds(a.showroom.id, b.showroom.id);
/** Unknown waiting time sorts last. */
const waiting = (offer: Evaluated) => offer.offer.waitingDays ?? Number.MAX_SAFE_INTEGER;

export const rankings: Record<Ranking, Comparator> = {
  value: (a, b) => a.evaluation.valuePrice - b.evaluation.valuePrice || stable(a, b),
  price: (a, b) => a.evaluation.payable - b.evaluation.payable || stable(a, b),
  distance: stable,
  delivery: (a, b) => waiting(a) - waiting(b) || stable(a, b),
};

/** A quote that leaves charges out isn't comparable: it goes after every complete one. */
const completeFirst =
  (comparator: Comparator): Comparator =>
  (a, b) =>
    Number(!a.evaluation.complete) - Number(!b.evaluation.complete) || comparator(a, b);

function winners(offers: Evaluated[], comparator: Comparator): Set<string> {
  const best = [...offers].sort(comparator)[0];
  if (!best) return new Set();
  return new Set(offers.filter((offer) => comparator(offer, best) <= 0).map((o) => o.showroom.id));
}

export function rankOffers(offers: Evaluated[], ranking: Ranking): RankedOffer[] {
  // Badges only among complete quotes: a partial quote must never look cheapest.
  const complete = offers.filter((offer) => offer.evaluation.complete);
  const badgeWinners: [Badge, Set<string>][] = [
    ["best_value", winners(complete, (a, b) => a.evaluation.valuePrice - b.evaluation.valuePrice)],
    ["lowest_price", winners(complete, (a, b) => a.evaluation.payable - b.evaluation.payable)],
    ["nearest", winners(complete, byDistance)],
    [
      "fastest_delivery",
      winners(
        complete.filter((offer) => offer.offer.waitingDays !== null),
        (a, b) => waiting(a) - waiting(b),
      ),
    ],
  ];
  return [...offers].sort(completeFirst(rankings[ranking])).map((offer) => ({
    ...offer,
    badges: badgeWinners.filter(([, ids]) => ids.has(offer.showroom.id)).map(([badge]) => badge),
  }));
}
