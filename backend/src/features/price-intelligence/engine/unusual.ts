/** ENGINE (pure): is this price far from what others quote (or paid) for the same purchase? */
import type { Counted, Flag } from "../models/market.model.js";
import { latestPerShowroom } from "./eligibility.js";
import { median } from "./median.js";

/** Fewer others than this say too little about what is usual. Only reviewers see it. */
export const MIN_BASELINE = 3;
/** The months before that still count for what is usual. */
export const BASELINE_MONTHS = 2;

export function unusual(
  value: number,
  /** Of the same kind (quoted or paid), for the same purchase, without this one. */
  others: readonly Counted[],
  limitBps: number,
): Flag | null {
  const compared =
    others[0]?.sourceType === "showroom_offer" ? latestPerShowroom(others) : [...others];
  const baseline = median(compared.map((one) => one.payablePaise));
  if (compared.length < MIN_BASELINE || !baseline) return null;
  const deviationBps = Math.round(((value - baseline) * 10_000) / baseline);
  if (Math.abs(deviationBps) <= limitBps) return null;
  return { value, baseline, baselineCount: compared.length, deviationBps };
}
