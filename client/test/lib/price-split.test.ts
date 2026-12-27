import { describe, expect, it } from "vitest";

import {
  calculateFairPrice,
  getQuoteForVariant,
} from "@/services/fairquote/testing/sample-pricing";
import { splitFairPrice, splitQuote } from "@/lib/price-split";

const amounts = (parts: ReturnType<typeof splitQuote>) =>
  Object.fromEntries(parts.map((part) => [part.id, part.amount]));

describe("splitFairPrice", () => {
  it("adds up to the low end of the fair on-road range", () => {
    const price = calculateFairPrice();
    const parts = splitFairPrice(price);

    expect(parts.reduce((sum, part) => sum + part.amount, 0)).toBe(price.fairLow);
    expect(amounts(parts)["ex-showroom"]).toBe(price.variant.exShowroom);
    expect(amounts(parts)["add-ons"]).toBe(0);
  });
});

describe("splitQuote", () => {
  it("puts every dealer rupee in exactly one part", () => {
    const quote = getQuoteForVariant();
    const parts = splitQuote(quote.lines);
    const dealerTotal = quote.lines.reduce((sum, line) => sum + line.dealerAmount, 0);

    expect(parts.reduce((sum, part) => sum + part.amount, 0)).toBe(dealerTotal);
    expect(amounts(parts)["add-ons"]).toBeGreaterThan(0);
  });

  it("recognises the API's ex_showroom line", () => {
    const parts = splitQuote([
      {
        id: "ex_showroom",
        label: "Ex-showroom",
        dealerAmount: 1_000_000,
        fairAmount: 1_000_000,
        bucket: "fixed",
        source: "",
        explanation: "",
      },
    ]);
    expect(amounts(parts)["ex-showroom"]).toBe(1_000_000);
    expect(amounts(parts).government).toBe(0);
  });
});
