/** DTO (out): market figures as JSON. A hidden month has no value and no counts. */
import {
  BY_PURCHASE,
  METRIC_UNITS,
  type DealerAccuracy,
  type InsuranceComparison,
  type MarketReview,
  type Trend,
} from "../models/market.model.js";

export function toTrendJson({ query, minDealers, asOf, periods }: Trend) {
  const { city, variantId, metric, ownerType, paymentMode, from, to } = query;
  const unit = METRIC_UNITS[metric];
  const byPurchase = BY_PURCHASE.includes(metric);
  return {
    ...{ city, variantId, metric, unit },
    /** Null: over every kind of buyer and payment, as it makes no difference to this figure. */
    ownerType: byPurchase ? ownerType : null,
    paymentMode: byPurchase ? paymentMode : null,
    ...{ from, to, minDealers, asOf },
    periods: periods.map(({ value, ...period }) => ({
      ...period,
      ...(unit === "paise" ? { valuePaise: value } : { days: value }),
    })),
  };
}

export const toInsuranceJson = ({ groups, ...comparison }: InsuranceComparison) => ({
  ...comparison,
  groups: groups.map(({ details, low, high, ...group }) => ({
    ...{ ...details, lowPaise: low, highPaise: high, ...group },
  })),
});

export const toAccuracyJson = ({ medianDifference, ...dealer }: DealerAccuracy) => ({
  ...dealer,
  medianDifferencePaise: medianDifference,
});

export const toReviewJson = ({ value, baseline, ...review }: MarketReview) => ({
  ...review,
  valuePaise: value,
  baselinePaise: baseline,
});
