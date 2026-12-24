/**
 * REPOSITORY: the admin's view of recorded quotes. Lists every
 * version, and fixes mistakes. A version is never edited or removed: a wrong one is marked
 * withdrawn with a reason, and a correction is a new version on the same dates.
 *
 * Every write locks the showroom's row first, exactly as publishing does (offer-store), so
 * publishes, corrections and withdrawals at one showroom happen one after another.
 */
import type { NewShowroomOffer, ReviewDecision, ShowroomOffer } from "../models/showroom.model.js";

export type OfferRecord = ShowroomOffer & {
  showroomName: string;
  variantName: string;
  notes: string | null;
  createdAt: Date;
  withdrawnAt: Date | null;
  withdrawnReason: string | null;
  /** Goes up with every review; send it back with the next one. */
  version: number;
  /** The latest decision; null = waiting for one. */
  review: ReviewDecision | null;
  /** The wrong version this one corrects. */
  replacesId: number | null;
};

export type OfferRecordFilter = {
  showroomId: string | null;
  variantId: string | null;
  /** Only quotes waiting for a decision. */
  toReview: boolean;
};

/** The right quote for a wrong version: showroom, car, kind of buyer and dates stay. */
export type OfferCorrection = Omit<
  NewShowroomOffer,
  "showroomId" | "variantId" | "ownerType" | "effectiveFrom"
>;

export type ImportOutcome = { saved: boolean; problems: (string | null)[] };

export interface OfferRecordRepository {
  list(filter: OfferRecordFilter, after: number | null, limit: number): Promise<OfferRecord[]>;
  find(id: number): Promise<OfferRecord | null>;
  correct(
    id: number,
    correction: OfferCorrection,
    reason: string,
  ): Promise<{ id: number; correctedId: number }>;
  /**
   * Tries every quote in one transaction and says what was wrong with each (null = fine), in
   * the order given. Saves all of them, or none: none if `save` is false (a check) or any fails.
   */
  importAll(offers: NewShowroomOffer[], save: boolean): Promise<ImportOutcome>;
  /** Takes a version away; the one before it covers its dates again (`reopenedId`). */
  withdraw(id: number, reason: string, by: string): Promise<{ reopenedId: number | null }>;
}
