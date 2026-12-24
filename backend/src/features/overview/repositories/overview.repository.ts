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
  /** Stored notifications and alerts that kept failing. */
  undelivered: number;
};

export interface OverviewRepository {
  get(today: IsoDate, age: { oldAfterDays: number; hiddenAfterDays: number }): Promise<Overview>;
}
