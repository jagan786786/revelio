import { ownerTypeLabel } from "@/lib/owner-type";
import type { MarketTrend, TrendParams } from "@/services/fairquote";
import { METRICS } from "./metrics";

const COLUMNS = [
  "month",
  "figure",
  "source",
  "value",
  "unit",
  "showrooms",
  "records",
  "coverage",
  "car",
  "city",
  "buyer",
  "payment",
  "updated_at",
];

/** RFC 4180, and nothing a spreadsheet would take for a formula. */
const cell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** What is on screen and no more: a month with too few showrooms has no value and no counts. */
export function trendCsv(
  trend: MarketTrend,
  { metric, ownerType, payment }: TrendParams,
  names: { car: string; city: string },
): string {
  const rows = trend.periods.map((period) => {
    const shown = period.value !== null;
    return [
      period.month,
      METRICS[metric].label,
      METRICS[metric].kind,
      period.value,
      trend.unit,
      shown ? period.dealers : null,
      shown ? period.observations : null,
      shown ? (period.inProgress ? "so far" : "full month") : "not enough data",
      names.car,
      names.city,
      trend.byPurchase ? ownerTypeLabel[ownerType] : "all",
      trend.byPurchase ? payment : "all",
      trend.asOf,
    ];
  });
  return [COLUMNS, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
