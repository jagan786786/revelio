import type { UseQueryResult } from "@tanstack/react-query";
import { CalendarRange } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import type { MarketMetric, MarketTrend, TrendPeriod } from "@/services/fairquote";
import { byYear } from "../lib/by-year";
import { METRICS, formatShort } from "../lib/metrics";
import { monthName } from "../lib/months";
import { CardState, NotEnough } from "./card-state";

/** The same months in different years. What happened, never what will. */
export function YearsCard({
  query,
  metric,
}: {
  query: UseQueryResult<MarketTrend>;
  metric: MarketMetric;
}) {
  return (
    <SectionCard
      id="years"
      icon={CalendarRange}
      title="The same month in other years"
      description={`${METRICS[metric].label}, over the last 36 months. An offer in one year is no promise of one in the next.`}
    >
      <CardState query={query}>{(trend) => <Years trend={trend} />}</CardState>
    </SectionCard>
  );
}

function Years({ trend }: { trend: MarketTrend }) {
  const { years, rows } = byYear(trend.periods);
  const known = trend.periods.some((period) => period.value !== null);
  if (!known) return <NotEnough minDealers={trend.minDealers} />;
  return (
    <div className="overflow-x-auto" tabIndex={0} aria-label="Months by year">
      <table className="w-full text-sm">
        <caption className="sr-only">The same months in different years</caption>
        <thead>
          <tr className="border-b text-left">
            <th scope="col" className="py-2 pr-3 font-semibold">
              Month
            </th>
            {years.map((year) => (
              <th
                key={year}
                scope="col"
                className="whitespace-nowrap px-2 py-2 text-right sm:px-3 font-semibold"
              >
                {year}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.month}>
              <th scope="row" className="py-2 pr-3 text-left font-normal">
                {monthName(row.month)}
              </th>
              {row.cells.map((period, index) => (
                <td
                  key={years[index]}
                  className="whitespace-nowrap px-2 py-2 text-right sm:px-3 tabular-nums"
                >
                  <Cell period={period} unit={trend.unit} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({ period, unit }: { period: TrendPeriod | null; unit: MarketTrend["unit"] }) {
  // Outside the 36 months.
  if (!period) return null;
  if (period.value === null) {
    return <span className="text-xs text-muted-foreground">Not enough data</span>;
  }
  return (
    <>
      <span className="font-semibold">{formatShort(period.value, unit)}</span>
      <span className="block text-xs text-muted-foreground">
        {period.dealers} showrooms{period.inProgress && ", so far"}
      </span>
    </>
  );
}
