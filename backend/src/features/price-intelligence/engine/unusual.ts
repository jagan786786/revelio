/** ENGINE (pure): is this price far from what others quote (or paid) for the same purchase? */
import type { Counted, Flag } from "../models/market.model.js";
import { latestPerDealer } from "./eligibility.js";
import { median } from "./median.js";
import { monthOf } from "./months.js";

/** Fewer others than this say too little about what is usual. Only reviewers see it. */
export const MIN_BASELINE = 3;
/** The months before that still count for what is usual. */
export const BASELINE_MONTHS = 2;

type Baseline = { baseline: number | null; count: number };
/** What each price of a group is held against. The group is gone through once, not once for each price. */
type Baselines = (one: Counted) => Baseline;

/**
 * A quote is held against the latest of each OTHER dealer: a dealer's own earlier quote, or another
 * of their showrooms, says nothing about whether they are dear.
 */
function amongDealers(quotes: readonly Counted[]): Baselines {
  const latest = latestPerDealer(quotes);
  const found = new Map<string, Baseline>();
  return ({ dealer }) => {
    const known = found.get(dealer);
    if (known) return known;
    const others = latest.filter((other) => other.dealer !== dealer);
    const baseline = median(others.map((other) => other.payablePaise));
    const result = { baseline, count: others.length };
    found.set(dealer, result);
    return result;
  };
}

/** A purchase is held against every other one: each is another buyer's. */
function amongPurchases(purchases: readonly Counted[]): Baselines {
  const sorted = purchases.map((one) => one.payablePaise).sort((a, b) => a - b);
  const count = sorted.length - 1;
  return ({ payablePaise }) => {
    // Without itself: everything after its place moves up by one.
    const place = firstAtLeast(sorted, payablePaise);
    const at = (n: number) => sorted[n < place ? n : n + 1] ?? 0;
    const middle = Math.floor(count / 2);
    const middles = count % 2 === 1 ? [at(middle)] : [at(middle - 1), at(middle)];
    return { baseline: count === 0 ? null : median(middles), count };
  };
}
function firstAtLeast(sorted: readonly number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((sorted[middle] ?? 0) < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

const baselinesOf = (group: readonly Counted[]): Baselines =>
  group[0]?.sourceType === "showroom_offer" ? amongDealers(group) : amongPurchases(group);

function flagOf(
  { payablePaise: value }: Counted,
  { baseline, count }: Baseline,
  limitBps: number,
): Flag | null {
  if (count < MIN_BASELINE || !baseline) return null;
  const deviationBps = Math.round(((value - baseline) * 10_000) / baseline);
  if (Math.abs(deviationBps) <= limitBps) return null;
  return { value, baseline, baselineCount: count, deviationBps };
}

/** `group`: everything of its kind (quoted or paid) for the same purchase, `one` among it. */
export const unusual = (one: Counted, group: readonly Counted[], limitBps: number): Flag | null =>
  flagOf(one, baselinesOf(group)(one), limitBps);

/** Which prices of a month are unusual, from everything that counts in it and the months before. */
export function unusualIn(month: string, window: readonly Counted[], limitBps: number): Counted[] {
  const groups = Map.groupBy(window, (one) =>
    [one.sourceType, one.ownerType, one.paymentMode].join("|"),
  );
  return [...groups.values()].flatMap((group) => {
    const baselines = baselinesOf(group);
    return group.filter(
      (one) => monthOf(one.observedOn) === month && flagOf(one, baselines(one), limitBps),
    );
  });
}
