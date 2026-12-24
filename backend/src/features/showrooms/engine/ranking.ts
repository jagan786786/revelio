/**
 * ENGINE (pure): order showrooms and mark the standouts.
 *
 * STRATEGY pattern: one comparator per ranking the buyer can choose. Ties always fall back
 * to distance, then id, so the order is stable between requests.
 */
import { paise } from "../../../shared/utils/money.js";
import type {
  Badge,
  Extremes,
  NearbyOffer,
  RankedOffer,
  Ranking,
} from "../models/showroom.model.js";

type Evaluated = NearbyOffer & Pick<RankedOffer, "evaluation">;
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

export const NO_EXTREMES: Extremes = Object.freeze({
  completeOffers: 0,
  lowestPayable: null,
  highestPayable: null,
  lowestValuePrice: null,
  nearestKm: null,
  fewestWaitingDays: null,
});

/** The same extremes the database works out over every match, for a list held in memory. */
export function extremesOf(offers: Evaluated[]): Extremes {
  const complete = offers.filter((offer) => offer.evaluation.complete);
  if (complete.length === 0) return NO_EXTREMES;
  const payable = complete.map((offer) => offer.evaluation.payable);
  const days = complete.flatMap((offer) => offer.offer.waitingDays ?? []);
  return {
    completeOffers: complete.length,
    lowestPayable: paise(Math.min(...payable)),
    highestPayable: paise(Math.max(...payable)),
    lowestValuePrice: paise(Math.min(...complete.map((offer) => offer.evaluation.valuePrice))),
    nearestKm: Math.min(...complete.map((offer) => offer.distanceKm)),
    fewestWaitingDays: days.length > 0 ? Math.min(...days) : null,
  };
}

/**
 * Badges go to complete quotes that match the best of ALL complete ones (`extremes`), so
 * "lowest price" on a list that was cut never points at the lowest of the part that is shown.
 */
export function rankOffers<Offer extends Evaluated>(
  offers: Offer[],
  ranking: Ranking,
  extremes: Extremes = extremesOf(offers),
): (Offer & Pick<RankedOffer, "badges">)[] {
  const badgesOf = ({ evaluation, distanceKm, offer }: Evaluated): Badge[] => {
    if (!evaluation.complete) return [];
    const earned: [Badge, boolean][] = [
      ["best_value", evaluation.valuePrice === extremes.lowestValuePrice],
      ["lowest_price", evaluation.payable === extremes.lowestPayable],
      ["nearest", distanceKm === extremes.nearestKm],
      [
        "fastest_delivery",
        offer.waitingDays !== null && offer.waitingDays === extremes.fewestWaitingDays,
      ],
    ];
    return earned.filter(([, won]) => won).map(([badge]) => badge);
  };
  return [...offers]
    .sort(completeFirst(rankings[ranking]))
    .map((offer) => ({ ...offer, badges: badgesOf(offer) }));
}
