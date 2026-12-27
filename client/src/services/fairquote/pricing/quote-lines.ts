import type { QuoteSummary } from "../quote-audit/quote-audit.types";
import type { ChargeBucket, PriceLine } from "./pricing.types";

/** Tolerance below which a difference is treated as rounding, not an overcharge. */
const OVERCHARGE_TOLERANCE = 500;

/**
 * How much of a line is above fair, by the API's own rule: anywhere in a range is fair, and only
 * what is over its high end counts. After an audit, the server's figure is used as it is.
 */
export function overchargeFor(line: PriceLine): number {
  if (line.overcharge !== undefined) return line.overcharge;
  const difference = line.dealerAmount - (line.fairHigh ?? line.fairAmount);
  return difference > OVERCHARGE_TOLERANCE ? difference : 0;
}

export function summarizeQuote(lines: PriceLine[]): QuoteSummary {
  const flaggedLines = lines.filter((line) => overchargeFor(line) > 0);
  return {
    dealerTotal: lines.reduce((sum, line) => sum + line.dealerAmount, 0),
    overcharge: flaggedLines.reduce((sum, line) => sum + overchargeFor(line), 0),
    flaggedLines,
  };
}

export const BUCKET_ORDER: ChargeBucket[] = ["fixed", "range", "optional"];

/** Lines grouped by bucket in display order; empty buckets are dropped. */
export function groupByBucket(lines: PriceLine[]) {
  return BUCKET_ORDER.map((bucket) => ({
    bucket,
    lines: lines.filter((line) => line.bucket === bucket),
  })).filter((group) => group.lines.length > 0);
}
