"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import type { MarketTrend } from "@/services/fairquote";
import { formatTick, layOut, ticksFor, type ChartPoint } from "../lib/chart";
import { formatShort, formatValue } from "../lib/metrics";
import { formatMonth, shortMonth } from "../lib/months";

/**
 * The months as a line, broken where there is no figure. The table under it says the same to a
 * screen reader. Lines are stretched with the box; dots and words are HTML, so they aren't.
 */
export function TrendChart({ trend, label }: { trend: MarketTrend; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const { periods, unit } = trend;
  const ticks = ticksFor(
    periods.flatMap(({ value }) => (value === null ? [] : [value])),
    unit,
  );
  const step = (ticks[1] ?? 0) - (ticks[0] ?? 0);
  const lines = layOut(periods, ticks);
  const points = lines.flat();
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const every = Math.ceil(periods.length / 5);
  const hovered = active === null ? null : (periods[active] ?? null);
  const at = active === null ? 0 : ((active + 0.5) / periods.length) * 100;

  return (
    <figure
      role="img"
      aria-label={`${label}: ${formatShort(first.period.value, unit)} in ${formatMonth(first.period.month)}, ${formatShort(last.period.value, unit)} in ${formatMonth(last.period.month)}. Every month is in the table below.`}
      className="grid grid-cols-[auto_1fr] gap-x-2"
    >
      <div className="relative h-52 text-right text-xs tabular-nums text-muted-foreground sm:h-64">
        {/* The widest one, unseen, keeps the column as wide as it needs to be. */}
        <span className="invisible block h-0">
          {ticks.map((tick) => (
            <span key={tick} className="block h-0">
              {formatTick(tick, unit, step)}
            </span>
          ))}
        </span>
        {ticks.map((tick, index) => (
          <span
            key={tick}
            className="absolute right-0 translate-y-1/2 leading-none"
            style={{ bottom: `${String((index / (ticks.length - 1)) * 100)}%` }}
          >
            {formatTick(tick, unit, step)}
          </span>
        ))}
      </div>
      <div className="relative h-52 sm:h-64" onPointerLeave={() => setActive(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute size-full">
          {ticks.map((tick, index) => (
            <line
              key={tick}
              x1="0"
              x2="100"
              y1={100 - (index / (ticks.length - 1)) * 100}
              y2={100 - (index / (ticks.length - 1)) * 100}
              className="stroke-border"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {active !== null && (
            <line
              x1={at}
              x2={at}
              y1="0"
              y2="100"
              className="stroke-muted-foreground"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {lines.map((line) => (
            <polyline
              key={line[0]?.period.month}
              points={line.map(({ x, y }) => `${String(x)},${String(y)}`).join(" ")}
              fill="none"
              className="stroke-primary"
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {points.map((point) => (
          <Dot key={point.period.month} point={point} />
        ))}
        <div className="absolute inset-0 flex">
          {periods.map((period, index) => (
            <div
              key={period.month}
              className="flex-1"
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
            />
          ))}
        </div>
        {hovered && (
          <div
            className={cn(
              "pointer-events-none absolute top-2 z-10 whitespace-nowrap rounded-md border bg-popover px-3 py-2 text-xs shadow-md",
              at > 50 ? "-translate-x-[calc(100%+0.5rem)]" : "translate-x-2",
            )}
            style={{ left: `${String(at)}%` }}
          >
            <p className="font-semibold">
              {hovered.value === null ? "Not enough data" : formatValue(hovered.value, unit)}
            </p>
            <p className="text-muted-foreground">
              {formatMonth(hovered.month)}
              {hovered.inProgress && ", so far"}
              {hovered.value !== null && `, ${String(hovered.dealers)} showrooms`}
            </p>
          </div>
        )}
      </div>
      <div className="col-start-2 mt-2 flex text-xs text-muted-foreground">
        {periods.map((period, index) => (
          <span key={period.month} className="relative h-4 min-w-0 flex-1">
            {/* Counted from the end, so the latest month always has its name. */}
            {(periods.length - 1 - index) % every === 0 && (
              <span
                className={cn(
                  "absolute whitespace-nowrap",
                  index === periods.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2",
                )}
              >
                {shortMonth(period.month)}
              </span>
            )}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Hollow while the month isn't over. */
const Dot = ({ point: { period, x, y } }: { point: ChartPoint }) => (
  <span
    className={cn(
      "absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
      period.inProgress ? "border-2 border-primary bg-card" : "bg-primary",
    )}
    style={{ left: `${String(x)}%`, top: `${String(y)}%` }}
  />
);
