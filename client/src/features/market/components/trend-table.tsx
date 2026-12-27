import type { MarketTrend } from "@/services/fairquote";
import { formatValue } from "../lib/metrics";
import { formatMonth } from "../lib/months";

/** Every month in words, the latest first. */
export function TrendTable({ trend, label }: { trend: MarketTrend; label: string }) {
  return (
    <div className="max-h-96 overflow-auto rounded-lg border" tabIndex={0} aria-label="All months">
      <table className="w-full text-sm">
        <caption className="sr-only">{label}, month by month</caption>
        <thead className="sticky top-0 bg-muted text-left">
          <tr>
            <th scope="col" className="px-2 py-2 sm:px-3 font-semibold">
              Month
            </th>
            <th scope="col" className="px-2 py-2 sm:px-3 text-right font-semibold">
              Middle value
            </th>
            <th scope="col" className="px-2 py-2 sm:px-3 text-right font-semibold">
              Showrooms
            </th>
            <th scope="col" className="px-2 py-2 sm:px-3 text-right font-semibold">
              Records
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {[...trend.periods].reverse().map((period) => (
            <tr key={period.month}>
              <th scope="row" className="px-2 py-2 sm:px-3 whitespace-nowrap text-left font-normal">
                {formatMonth(period.month)}
                {period.inProgress && <span className="text-muted-foreground"> (so far)</span>}
              </th>
              {period.value === null ? (
                <td colSpan={3} className="px-2 py-2 sm:px-3 text-muted-foreground">
                  Not enough data
                </td>
              ) : (
                <>
                  <td className="px-2 py-2 sm:px-3 text-right font-semibold tabular-nums">
                    {formatValue(period.value, trend.unit)}
                  </td>
                  <td className="px-2 py-2 sm:px-3 text-right tabular-nums">{period.dealers}</td>
                  <td className="px-2 py-2 sm:px-3 text-right tabular-nums">
                    {period.observations}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
