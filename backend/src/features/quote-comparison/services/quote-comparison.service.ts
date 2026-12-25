/** SERVICE: reads the picked versions (the caller's own, or nothing) and compares them. */
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { compareQuotes } from "../engine/compare-quotes.js";
import type {
  OwnedQuoteReader,
  QuoteComparison,
  QuotePick,
} from "../models/quote-comparison.model.js";

export class QuoteComparisonService {
  constructor(
    private readonly quotes: OwnedQuoteReader,
    private readonly clock: Clock = systemClock,
  ) {}

  async compare(userId: string, picks: readonly QuotePick[]): Promise<QuoteComparison> {
    const read = await Promise.all(picks.map((pick) => this.quotes.read(userId, pick)));
    return compareQuotes(read, todayInIndia(this.clock()));
  }
}
