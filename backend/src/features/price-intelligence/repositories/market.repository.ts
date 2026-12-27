/** REPOSITORY (interfaces): the observations and what is worked out from them. */
import type { MarketRecord, MarketSourceRef } from "../../../shared/domain/market-source.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type { Completeness } from "../engine/eligibility.js";
import type {
  AccuracyRow,
  City,
  Counted,
  MarketReview,
  MonthKey,
  ReviewDecision,
  ReviewStatus,
  StoredFigure,
  TrendQuery,
} from "../models/market.model.js";

export type RecordOutcome =
  | "recorded"
  /** It was known already, exactly like this. */
  | "unchanged"
  /** This event was handled before. */
  | "repeated"
  /** It changed after `seen` was read: look again. */
  | "moved_on";

export interface ObservationRepository {
  /** The source as it is now; null if there is none. */
  read(source: MarketSourceRef): Promise<MarketRecord | null>;
  /**
   * Stores what the source says now, works out the months it is or was in, and flags an odd price:
   * all of it or nothing. `complete` was worked out for `seen`.
   */
  record(
    seen: MarketRecord,
    complete: Completeness,
    eventId: string | null,
  ): Promise<RecordOutcome>;
  /** Sources that were ever decided on, a page at a time. */
  listSources(
    sourceType: MarketSourceRef["sourceType"],
    after: string | null,
    limit: number,
  ): Promise<string[]>;
  /** Every month there is an observation or a figure in. */
  listMonths(): Promise<MonthKey[]>;
  /** Works one month out again; whether it was different. */
  rebuild(month: MonthKey): Promise<boolean>;
  /** Starts the daily comparison, unless one ran or is running. Its id. */
  /**
   * Looks again at a page of prices that nobody was asked about: when they came in there may have been
   * too few others to compare with. Returns where the next page starts, or null.
   */
  flagUnusual(after: string | null, limit: number): Promise<string | null>;
  startReconciliation(): Promise<number | null>;
  finishReconciliation(id: number, found: { missed: number; drifted: number }): Promise<void>;
}

export interface MarketReader {
  trend(query: TrendQuery): Promise<StoredFigure[]>;
  /** Where there is an open showroom. */
  cities(): Promise<City[]>;
  quotesSince(city: string, variantId: string, since: IsoDate): Promise<Counted[]>;
  purchasesSince(city: string, since: IsoDate): Promise<AccuracyRow[]>;
}

export interface MarketReviewRepository {
  list(status: ReviewStatus | null, after: string | null, limit: number): Promise<MarketReview[]>;
  /** The figures follow (outbox). */
  decide(decision: ReviewDecision): Promise<"decided" | "not_found" | "moved" | "own_entry">;
}
