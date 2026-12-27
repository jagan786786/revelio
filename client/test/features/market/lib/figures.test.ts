import { describe, expect, it } from "vitest";

import { byYear } from "@/features/market/lib/by-year";
import { formatTick, layOut, ticksFor } from "@/features/market/lib/chart";
import { formatShort } from "@/features/market/lib/metrics";
import { addMonths, formatMonth, lastMonths } from "@/features/market/lib/months";
import { trendCsv } from "@/features/market/lib/trend-csv";
import type { TrendParams, TrendPeriod } from "@/services/fairquote";

const period = (month: string, value: number | null, inProgress = false): TrendPeriod => ({
  month,
  inProgress,
  value,
  dealers: value === null ? null : 5,
  observations: value === null ? null : 7,
});

describe("months", () => {
  it("are India's: 19:00 UTC on 31 January is already February", () => {
    const now = new Date("2026-01-31T19:00:00Z");
    expect(lastMonths(12, now)).toEqual({ from: "2025-03", to: "2026-02" });
    expect(lastMonths(12, new Date("2026-01-31T18:00:00Z")).to).toBe("2026-01");
  });

  it("carry over the year both ways", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2025-12", 1)).toBe("2026-01");
    expect(formatMonth("2026-02")).toBe("Feb 2026");
  });
});

describe("the line", () => {
  it("breaks at a month without a figure, and never drops to zero for it", () => {
    const periods = [
      period("2026-01", 10_00_000),
      period("2026-02", 10_40_000),
      period("2026-03", null),
      period("2026-04", 10_20_000),
    ];
    const lines = layOut(periods, [10_00_000, 10_50_000]);
    expect(lines.map((line) => line.map((point) => point.period.month))).toEqual([
      ["2026-01", "2026-02"],
      ["2026-04"],
    ]);
    expect(lines[0]?.[0]).toMatchObject({ x: 12.5, y: 100 });
  });

  it("keeps a real zero apart from a missing month", () => {
    expect(layOut([period("2026-01", 0)], [0, 10])).toHaveLength(1);
    expect(layOut([period("2026-01", null)], [0, 10])).toEqual([]);
  });

  it.each([
    [[10_40_000], "rupees"],
    [[0], "rupees"],
    [[9_98_000, 10_60_000], "rupees"],
    [[15_000, 15_000], "rupees"],
    [[12, 45], "days"],
  ] as const)("has a few round marks around %j", (values, unit) => {
    const ticks = ticksFor([...values], unit);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(ticks[0]).toBeGreaterThanOrEqual(0);
    expect(ticks[0]).toBeLessThanOrEqual(Math.min(...values));
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(Math.max(...values));
    const names = ticks.map((tick) => formatTick(tick, unit, ticks[1]! - ticks[0]!));
    expect(new Set(names).size).toBe(names.length);
  });
});

it("rounds for display only: ₹10,40,000 is ₹10.4 L", () => {
  expect(formatShort(10_40_000, "rupees")).toBe("₹10.4 L");
  expect(formatShort(1, "days")).toBe("1 day");
});

it("puts the same months of different years side by side", () => {
  const { years, rows } = byYear([
    period("2025-11", 1),
    period("2025-12", null),
    period("2026-11", 2),
    period("2026-12", 3, true),
  ]);
  expect(years).toEqual(["2025", "2026"]);
  expect(rows.map((row) => row.cells.map((cell) => cell?.value))).toEqual([
    [1, 2],
    [null, 3],
  ]);
});

describe("the download", () => {
  const params: TrendParams = {
    city: "TG-Hyderabad",
    variantId: "x",
    metric: "payable",
    ownerType: "individual",
    payment: "cash",
    from: "2026-01",
    to: "2026-02",
  };
  const trend = {
    unit: "rupees" as const,
    byPurchase: true,
    minDealers: 5,
    asOf: "2026-02-10T00:00:00Z",
    periods: [period("2026-01", 10_40_000), period("2026-02", null, true)],
  };

  it("says nothing about a held-back month, and says where the figure is from", () => {
    const [head, january, february] = trendCsv(trend, params, {
      car: "Thar, LX",
      city: "Hyderabad",
    }).split("\r\n");
    expect(head).toMatch(/^month,figure,source,value/);
    expect(january).toContain('Quoted by showrooms,1040000,rupees,5,7,full month,"Thar, LX"');
    expect(february).toContain("Quoted by showrooms,,rupees,,,not enough data");
  });

  it("holds nothing a spreadsheet would run", () => {
    expect(trendCsv(trend, params, { car: "=1+1", city: "H" })).toContain(",'=1+1,");
  });
});
