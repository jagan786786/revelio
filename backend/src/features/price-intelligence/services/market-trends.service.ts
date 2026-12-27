/** SERVICE: the figures buyers see, each only with enough showrooms behind it. */
import { todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { dealerAccuracy, insuranceGroups, periodsOf } from "../engine/coverage.js";
import { addMonths, firstDay, monthOf, monthsFrom } from "../engine/months.js";
import type {
  City,
  DealerAccuracy,
  InsuranceComparison,
  MarketPolicy,
  Month,
  Trend,
  TrendQuery,
} from "../models/market.model.js";
import type { MarketReader } from "../repositories/market.repository.js";

const DEFAULT_MONTHS = 12;
/** Premiums change: only what was quoted lately compares. */
const INSURANCE_MONTHS = 6;
const ACCURACY_MONTHS = 24;

export type TrendRequest = Omit<TrendQuery, "from" | "to"> & {
  from?: Month | undefined;
  to?: Month | undefined;
};

export class MarketTrendsService {
  constructor(
    private readonly reader: MarketReader,
    private readonly policy: MarketPolicy,
    private readonly clock: Clock,
  ) {}

  /** Without months: the last twelve, this one included. */
  async trend(request: TrendRequest): Promise<Trend> {
    const current = this.thisMonth();
    const to = request.to ?? current;
    const query = { ...request, to, from: request.from ?? addMonths(to, 1 - DEFAULT_MONTHS) };
    const { minDealers } = this.policy;
    const figures = await this.reader.trend(query);
    const periods = periodsOf(monthsFrom(query.from, to), figures, { minDealers, current });
    const shown = new Set(
      periods.filter((one) => one.coverage === "published").map((one) => one.month),
    );
    const refreshed = figures
      .filter((figure) => shown.has(figure.month))
      .map((figure) => figure.refreshedAt.getTime());
    const asOf = refreshed.length > 0 ? new Date(Math.max(...refreshed)) : null;
    return { query, minDealers, asOf, periods };
  }

  cities(): Promise<City[]> {
    return this.reader.cities();
  }

  async insurance(city: string, variantId: string): Promise<InsuranceComparison> {
    const { minDealers } = this.policy;
    const since = firstDay(addMonths(this.thisMonth(), 1 - INSURANCE_MONTHS));
    const quotes = await this.reader.quotesSince(city, variantId, since);
    return { since, minDealers, ...insuranceGroups(quotes, minDealers) };
  }

  async accuracy(
    city: string,
  ): Promise<{ since: string; minMatched: number; dealers: DealerAccuracy[] }> {
    const { minMatchedPurchases: minMatched } = this.policy;
    const since = firstDay(addMonths(this.thisMonth(), 1 - ACCURACY_MONTHS));
    const rows = await this.reader.purchasesSince(city, since);
    return { since, minMatched, dealers: dealerAccuracy(rows, minMatched) };
  }

  private thisMonth(): Month {
    return monthOf(todayInIndia(this.clock()));
  }
}
