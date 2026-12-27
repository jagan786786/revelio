import { describe, expect, it, vi } from "vitest";

import { marketTrendQuery, type TrendParams } from "@/services/fairquote";
import { createMarketApi, toMarketTrend } from "@/services/fairquote/market/market.api";

const params: TrendParams = {
  city: "TG-Hyderabad",
  variantId: "thar",
  ownerType: "individual",
  payment: "cash",
  metric: "payable",
  from: "2026-01",
  to: "2026-02",
};

describe("market figures from the API", () => {
  it("keeps a held-back month apart from zero", () => {
    const month = { inProgress: false, observations: 5, dealers: 5 };
    const { periods, unit } = toMarketTrend({
      unit: "paise",
      ownerType: "individual",
      minDealers: 5,
      asOf: null,
      periods: [
        { ...month, month: "2026-01", coverage: "published", valuePaise: 0 },
        {
          ...month,
          ...{ month: "2026-02", coverage: "insufficient", valuePaise: null },
          ...{ observations: null, dealers: null },
        },
      ],
    });
    expect(unit).toBe("rupees");
    expect(periods.map((period) => period.value)).toEqual([0, null]);
    expect(periods[1]).toMatchObject({ observations: null, dealers: null });
  });

  it("asks with every filter, under the API's own names", async () => {
    const request = vi.fn().mockResolvedValue({ unit: "days", ownerType: null, periods: [] });
    await createMarketApi(request).getMarketTrend(params);
    expect(request).toHaveBeenCalledWith(
      "/v1/market/trends?city=TG-Hyderabad&variantId=thar&ownerType=individual&metric=payable&from=2026-01&to=2026-02&paymentMode=cash",
    );
  });

  it("caches each combination of filters by itself", () => {
    const changes: Partial<TrendParams>[] = [
      { city: "TG-Warangal" },
      { variantId: "other" },
      { ownerType: "company" },
      { payment: "loan" },
      { metric: "paid" },
      { from: "2025-01" },
      { to: "2026-03" },
    ];
    const keys = [{}, ...changes].map((change) =>
      JSON.stringify(marketTrendQuery({ ...params, ...change }).queryKey),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });
});
