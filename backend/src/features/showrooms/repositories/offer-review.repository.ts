/**
 * REPOSITORY: reviewers' decisions on quotes. A decision is for the version of the quote the
 * reviewer had on screen; if someone else has decided since, or the quote was corrected or
 * withdrawn, it is refused (409) and nothing is saved.
 */
import type { ReviewDecision } from "../models/showroom.model.js";

export type NewReview = {
  version: number;
  decision: ReviewDecision;
  /** Where the proof is kept (a link or a file reference). Private to reviewers. */
  evidenceRef: string | null;
  reason: string | null;
  by: string;
};

export type OfferReview = {
  id: number;
  offerId: number;
  reviewedVersion: number;
  decision: ReviewDecision;
  reviewerId: string;
  reviewedAt: Date;
  evidenceRef: string | null;
  reason: string | null;
};

export interface OfferReviewRepository {
  /**
   * Saves the decision, its activity entry and, when it makes a quote public for the first
   * time, the event that alerts buyers: all of it or none.
   */
  add(offerId: number, review: NewReview): Promise<{ id: number; version: number }>;
  /** Every decision on this quote and on the wrong versions it corrects, newest first. */
  list(offerId: number): Promise<OfferReview[]>;
}
