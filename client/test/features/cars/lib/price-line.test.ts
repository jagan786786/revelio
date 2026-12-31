import { describe, expect, it } from "vitest";

import { priceLine } from "@/features/cars/lib/price-line";

const quote = (id: string, price: number, complete = true) => ({ id, name: id, price, complete });
const fair = { fairLow: 1_880_000, fairHigh: 1_910_000 };

describe("priceLine", () => {
  it("puts every price between the ends, with the fair stretch", () => {
    const line = priceLine([quote("b", 1_930_000), quote("a", 1_830_000)], fair)!;
    expect(line.marks.map(({ id, at }) => [id, at])).toEqual([
      ["a", 4],
      ["b", 96],
    ]);
    expect(line.fair.from).toBeCloseTo(50);
    expect(line.fair.to).toBeCloseTo(77.6);
    expect([line.lowest.id, line.highest.id]).toEqual(["a", "b"]);
  });

  it("makes room for the fair stretch when every price is below it", () => {
    const line = priceLine([quote("a", 1_830_000), quote("b", 1_850_000)], fair)!;
    expect(line.fair.to).toBe(96);
    expect(line.highest.at).toBeLessThan(line.fair.from);
  });

  it("leaves out a price without all its charges, however low", () => {
    const quotes = [quote("half", 1_500_000, false), quote("a", 1_850_000), quote("b", 1_890_000)];
    expect(priceLine(quotes, fair)?.lowest.id).toBe("a");
  });

  it("is not there with nothing to compare", () => {
    expect(priceLine([], fair)).toBeNull();
    expect(priceLine([quote("a", 1_850_000), quote("half", 1_500_000, false)], fair)).toBeNull();
    expect(priceLine([quote("a", 1_850_000), quote("b", 1_850_000)], fair)).toBeNull();
  });
});
