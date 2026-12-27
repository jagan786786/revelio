import type { TrendPeriod } from "@/services/fairquote";

export type YearTable = {
  years: string[];
  /** January first; only months seen in more than one year. */
  rows: { month: string; cells: (TrendPeriod | null)[] }[];
};

/** The same calendar months side by side, year by year. A month without a figure stays one. */
export function byYear(periods: TrendPeriod[]): YearTable {
  const years = [...new Set(periods.map((period) => period.month.slice(0, 4)))].sort();
  const known = new Map(periods.map((period) => [period.month, period]));
  const rows = Array.from({ length: 12 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      month: `2000-${number}`,
      cells: years.map((year) => known.get(`${year}-${number}`) ?? null),
    };
  });
  return { years, rows: rows.filter((row) => row.cells.filter(Boolean).length > 1) };
}
