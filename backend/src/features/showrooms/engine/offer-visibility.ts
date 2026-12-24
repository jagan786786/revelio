/**
 * ENGINE (pure): may buyers see this quote today, and if not, why? The database applies the same
 * rule when it searches (shared/database/visible-offer.ts); this says it for one quote.
 */
import type { IsoDate } from "../../../shared/utils/types.js";
import type { ReviewDecision } from "../models/showroom.model.js";

export type OfferVisibility =
  "visible" | "withdrawn" | "waiting_for_review" | "rejected" | "upcoming" | "expired" | "too_old";

export type OfferFacts = {
  validFrom: IsoDate;
  /** First day it no longer applies; null = open-ended. */
  validUntil: IsoDate | null;
  collectedOn: IsoDate;
  withdrawnAt: Date | null;
  review: ReviewDecision | null;
};

const DAY_MS = 86_400_000;

export function offerVisibility(
  offer: OfferFacts,
  today: IsoDate,
  hiddenAfterDays: number,
): OfferVisibility {
  if (offer.withdrawnAt) return "withdrawn";
  if (offer.review === null) return "waiting_for_review";
  if (offer.review === "rejected") return "rejected";
  if (offer.validFrom > today) return "upcoming";
  if (offer.validUntil !== null && offer.validUntil <= today) return "expired";
  return lastDayShown(offer, hiddenAfterDays) < today ? "too_old" : "visible";
}

/** The last day buyers see it, if it is approved: it ends, or is too old to trust. */
export function lastDayShown(
  { collectedOn, validUntil }: Pick<OfferFacts, "collectedOn" | "validUntil">,
  hiddenAfterDays: number,
): IsoDate {
  const tooOldAfter = addDays(collectedOn, hiddenAfterDays);
  if (validUntil === null) return tooOldAfter;
  const lastValid = addDays(validUntil, -1);
  return lastValid < tooOldAfter ? lastValid : tooOldAfter;
}

const addDays = (date: IsoDate, days: number): IsoDate =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
