import { describe, expect, it } from "vitest";

import type { Showroom } from "@/services/fairquote";
import { summarizeShowrooms } from "@/features/compare/lib/summarize-showrooms";

const showroom = (name: string, price: number, more: Partial<Showroom> = {}): Showroom => ({
  id: name,
  name,
  area: "Kondapur",
  distanceKm: 5,
  price,
  valuePrice: price,
  complete: true,
  badges: [],
  confidence: "verified",
  highlights: [],
  history: [],
  ...more,
});

describe("summarizeShowrooms", () => {
  // The seeded Thar: Metro is the best value, but Kukatpally asks for less money.
  const metro = showroom("Metro", 18_42_200, { valuePrice: 18_30_000, distanceKm: 7 });
  const kukatpally = showroom("Kukatpally", 18_36_600, { distanceKm: 9 });

  it("calls lowest what the buyer pays least for, whatever the order", () => {
    for (const board of [
      [metro, kukatpally],
      [kukatpally, metro],
    ]) {
      const { lowest, highest, nearest } = summarizeShowrooms(board);
      expect([lowest?.name, highest?.name, nearest?.name]).toEqual([
        "Kukatpally",
        "Metro",
        "Metro",
      ]);
    }
  });

  it("never lets a quote that leaves charges out be the lowest", () => {
    const partial = showroom("Partial", 15_65_000, { complete: false, confidence: "estimated" });
    expect(summarizeShowrooms([metro, partial])).toMatchObject({
      lowest: metro,
      highest: metro,
      verifiedCount: 1,
    });
    expect(summarizeShowrooms([partial])).toMatchObject({ lowest: null, highest: null });
  });

  it("copes with no showrooms", () => {
    expect(summarizeShowrooms([])).toEqual({
      lowest: null,
      highest: null,
      verifiedCount: 0,
      nearest: undefined,
    });
  });
});
