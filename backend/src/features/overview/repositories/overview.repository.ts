/**
 * REPOSITORY: what needs an admin's attention. Each part is one query
 * that returns the first few items and how many there are in all.
 */
import type { IsoDate } from "../../../shared/utils/types.js";

/** The first few, and the full count. */
export type Attention<T> = { total: number; items: T[] };

export type OldQuote = {
  id: number;
  showroomId: string;
  showroomName: string;
  variantName: string;
  collectedOn: IsoDate;
};

export type Overview = {
  newEnquiries: { total: number; oldestAt: Date | null };
  /** Collected long ago but still shown to buyers. */
  oldQuotes: Attention<OldQuote>;
  /** So old that buyers no longer see them. */
  hiddenQuotes: Attention<OldQuote>;
  showroomsWithoutQuote: Attention<{ id: string; name: string; area: string }>;
  carsWithoutPrice: Attention<{ id: string; name: string }>;
  /** Quotes nobody has approved or rejected: buyers don't see them. */
  quotesToReview: Attention<OldQuote>;
  /** Tax rules in force that nobody has compared with the authority's own text. */
  unreviewedRules: Attention<{ id: number; component: string; place: string; source: string }>;
  /** Since when the oldest undelivered notification is due; null = none is waiting. */
  oldestPendingAt: Date | null;
  /** Stored notifications and alerts that kept failing. */
  undelivered: number;
};

/** A car on sale that some buyers would get an error for instead of a price. */
export type UnpricedCase = { variantId: string; name: string; stateCode: string; problem: string };

export interface OverviewRepository {
  get(today: IsoDate, age: { oldAfterDays: number; hiddenAfterDays: number }): Promise<Overview>;
}
