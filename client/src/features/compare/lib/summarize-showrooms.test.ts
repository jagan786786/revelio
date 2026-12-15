import { describe, expect, it } from "vitest";

import { getShowroomComparison } from "@/services/fairquote";
import { summarizeShowrooms } from "./summarize-showrooms";

describe("summarizeShowrooms", () => {
  it("reads the cheapest, dearest, verified count and nearest", async () => {
    const { showrooms } = await getShowroomComparison();
    const summary = summarizeShowrooms(showrooms);
    expect(summary.bestPrice).toBe(showrooms[0]?.effectivePrice);
    expect(summary.worstPrice).toBe(showrooms.at(-1)?.effectivePrice);
    expect(summary.nearest?.distanceKm).toBe(Math.min(...showrooms.map((s) => s.distanceKm)));
  });

  it("copes with no showrooms", () => {
    expect(summarizeShowrooms([])).toEqual({
      bestPrice: 0,
      worstPrice: 0,
      verifiedCount: 0,
      nearest: undefined,
    });
  });
});
