import type { MetricUnit, TrendPeriod } from "@/services/fairquote";
import { formatLakhs, formatRupees } from "@/lib/format";

/** A round step near `rough`: 1, 2 or 5 times a power of ten. */
function roundStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(rough));
  const times = rough / power;
  return (times <= 1 ? 1 : times <= 2 ? 2 : times <= 5 ? 5 : 10) * power;
}

/** Round values from just under the lowest to just over the highest. Never under zero. */
export function ticksFor(values: number[], unit: MetricUnit): number[] {
  if (values.length === 0) return [];
  const low = Math.min(...values);
  const high = Math.max(...values);
  // All alike: some room around the line, so a flat month doesn't look like a cliff.
  const room = Math.max(high - low, high * 0.04, unit === "days" ? 4 : 1000);
  const step = Math.max(1, roundStep(room / 3));
  const first = Math.max(0, Math.floor((low - step / 4) / step) * step);
  const last = Math.ceil((high + step / 4) / step) * step;
  return Array.from({ length: Math.round((last - first) / step) + 1 }, (_, n) => first + n * step);
}

/** Enough decimals that two ticks never read the same. */
export function formatTick(value: number, unit: MetricUnit, step: number): string {
  if (unit === "days") return String(value);
  if (value < 100_000) return formatRupees(value);
  return formatLakhs(value, step >= 10_000 ? 1 : step >= 1_000 ? 2 : 3);
}

export type ChartPoint = { period: TrendPeriod & { value: number }; x: number; y: number };

/**
 * Where each month goes, in percent of the plot. A month without a figure ends the line: joining
 * its neighbours would draw a price nobody quoted.
 */
export function layOut(periods: TrendPeriod[], ticks: number[]): ChartPoint[][] {
  const bottom = ticks[0] ?? 0;
  const height = (ticks.at(-1) ?? 1) - bottom || 1;
  const lines: ChartPoint[][] = [];
  let line: ChartPoint[] = [];
  periods.forEach((period, index) => {
    if (period.value === null) {
      if (line.length > 0) lines.push(line);
      line = [];
      return;
    }
    line.push({
      period: { ...period, value: period.value },
      x: ((index + 0.5) / periods.length) * 100,
      y: 100 - ((period.value - bottom) / height) * 100,
    });
  });
  if (line.length > 0) lines.push(line);
  return lines;
}
