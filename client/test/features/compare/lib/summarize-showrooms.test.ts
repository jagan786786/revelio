import { describe, expect, it } from "vitest";

import type { Showroom, ShowroomComparison } from "@/services/fairquote";
import { priceRangeOf } from "@/services/fairquote/testing/sample-showrooms";
import { cars } from "@/services/fairquote/testing/sample-pricing";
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

  const board = (showrooms: Showroom[], more: Partial<ShowroomComparison> = {}) =>
    summarizeShowrooms({
      variant: cars[0]!,
      radiusKm: 20,
      total: showrooms.length,
      priceRange: priceRangeOf(showrooms),
      showrooms,
      sourceNote: "",
      ...more,
    });

  it("calls lowest what the buyer pays least for, whatever the order", () => {
    for (const showrooms of [
      [metro, kukatpally],
      [kukatpally, metro],
    ]) {
      const { range, lowestName, nearest } = board(showrooms);
      expect(range).toEqual({ completeQuotes: 2, lowest: 18_36_600, highest: 18_42_200 });
      expect([lowestName, nearest?.name]).toEqual(["Kukatpally", "Metro"]);
    }
  });

  it("never lets a quote that leaves charges out be the lowest", () => {
    const partial = showroom("Partial", 15_65_000, { complete: false, confidence: "estimated" });
    expect(board([metro, partial])).toMatchObject({
      range: { completeQuotes: 1, lowest: metro.price, highest: metro.price },
      lowestName: "Metro",
      verifiedCount: 1,
    });
    expect(board([partial])).toMatchObject({ range: null, lowestName: null });
  });

  it("takes the range from the API, which knows the quotes beyond the end of the list", () => {
    const priceRange = { completeQuotes: 51, lowest: 18_36_600, highest: 25_00_000 };
    expect(board([kukatpally, metro], { total: 51, priceRange })).toMatchObject({
      range: { highest: 25_00_000 },
      notListed: 49,
    });
  });

  it("copes with no showrooms, and with no answer yet", () => {
    const empty = { range: null, lowestName: null, verifiedCount: 0, notListed: 0 };
    expect(board([])).toEqual({ ...empty, nearest: undefined });
    expect(summarizeShowrooms(null)).toEqual({ ...empty, nearest: undefined });
  });
});
