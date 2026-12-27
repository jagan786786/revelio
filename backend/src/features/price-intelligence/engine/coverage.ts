/**
 * ENGINE (pure): whether there is enough behind a figure to show it. Below the limit nothing is said,
 * not even how many there are: from a small count and a price, people could work out whose it is.
 */
import type {
  AccuracyRow,
  DealerAccuracy,
  InsuranceComparison,
  Counted,
  Month,
  StoredFigure,
  TrendPeriod,
} from "../models/market.model.js";
import { readInsurancePackage } from "../../../shared/domain/insurance-package.js";
import { latestPerDealer } from "./eligibility.js";
import { median } from "./median.js";

const HIDDEN = {
  coverage: "insufficient",
  value: null,
  observations: null,
  dealers: null,
} as const;

/** Every month asked for, also those with nothing: a gap is shown as a gap. */
export function periodsOf(
  months: readonly Month[],
  figures: readonly StoredFigure[],
  { minDealers, current }: { minDealers: number; current: Month },
): TrendPeriod[] {
  const byMonth = new Map(figures.map((figure) => [figure.month, figure]));
  return months.map((month) => {
    const found = byMonth.get(month);
    const inProgress = month === current;
    if (!found || found.median === null || found.dealerCount < minDealers) {
      return { month, inProgress, ...HIDDEN };
    }
    return {
      ...{ month, inProgress, coverage: "published", value: found.median },
      ...{ observations: found.sampleSize, dealers: found.dealerCount },
    };
  });
}

/** Premiums side by side only where the cover, its years and its add-ons are all the same. */
export function insuranceGroups(
  quotes: readonly Counted[],
  minDealers: number,
): Pick<InsuranceComparison, "groups" | "missingDetails"> {
  const priced = latestPerDealer(quotes).filter((one) => one.insurancePaise !== null);
  const packages = Map.groupBy(priced, (one) => one.insurancePackage);
  const groups = [...packages].flatMap(([key, group]) => {
    const dealers = new Set(group.map((one) => one.dealer)).size;
    if (key === null || dealers < minDealers) return [];
    const premiums = group.map((one) => one.insurancePaise ?? 0);
    return [
      {
        details: readInsurancePackage(key),
        low: Math.min(...premiums),
        high: Math.max(...premiums),
        observations: group.length,
        dealers,
      },
    ];
  });
  return {
    groups: groups.sort((a, b) => b.observations - a.observations || a.low - b.low),
    missingDetails: packages.has(null),
  };
}

/** How far the final bill was from the accepted quote, for dealers with enough matched purchases. */
export function dealerAccuracy(rows: readonly AccuracyRow[], minMatched: number): DealerAccuracy[] {
  return [...Map.groupBy(rows, (row) => row.dealer).values()]
    .flatMap((purchases) => {
      const count = (match: AccuracyRow["match"]) =>
        purchases.filter((row) => row.match === match).length;
      const matched = purchases.filter((row) => row.match === "matched");
      const difference = median(matched.map((row) => Math.abs(row.paidPaise - row.quotedPaise)));
      if (matched.length < minMatched || difference === null) return [];
      return [
        {
          dealerName: purchases[0]?.dealerName ?? "",
          medianDifference: difference,
          matched: matched.length,
          excluded: {
            changedPackage: count("changed_package"),
            laterQuote: count("later_quote"),
            unconfirmedQuote: count("unconfirmed_quote"),
          },
        },
      ];
    })
    .sort((a, b) => a.medianDifference - b.medianDifference);
}
