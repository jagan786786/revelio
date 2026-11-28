import { describe, expect, it } from "vitest";

import {
  getFairPrice,
  getQuoteForVariant,
  getSampleQuote,
  getShowroomComparison,
  rankShowrooms,
} from "./api";
import { cars } from "./mock-data";
import {
  calculateFairPrice,
  groupByBucket,
  overchargeFor,
  summarizeQuote,
  TELANGANA_RATES,
} from "./pricing";

describe("calculateFairPrice", () => {
  it("applies Telangana fixed charges to the ex-showroom price", () => {
    const price = calculateFairPrice({ variantId: "thar-lx-4wd-at", payment: "loan" });
    const ex = 1_525_000;
    const expected =
      ex +
      Math.round(ex * TELANGANA_RATES.roadTax) +
      Math.round(ex * TELANGANA_RATES.registration) +
      Math.round(ex * TELANGANA_RATES.tcs) +
      TELANGANA_RATES.hypothecation;
    expect(price.fixedTotal).toBe(expected);
    expect(price.fairLow).toBeLessThan(price.fairHigh);
  });

  it("drops hypothecation for cash buyers", () => {
    const cash = calculateFairPrice({ payment: "cash" });
    expect(cash.lines.find((line) => line.id === "hypothecation")?.fairAmount).toBe(0);
  });

  it("skips TCS below ₹10 lakh", () => {
    cars.push({ ...cars[2]!, id: "test-cheap", exShowroom: 900_000 });
    const price = calculateFairPrice({ variantId: "test-cheap" });
    expect(price.lines.find((line) => line.id === "tcs")?.fairAmount).toBe(0);
    cars.pop();
  });

  it("treats optional add-ons as ₹0 fair amount", () => {
    for (const line of calculateFairPrice().lines.filter((item) => item.bucket === "optional")) {
      expect(line.fairAmount).toBe(0);
    }
  });
});

describe("summarizeQuote", () => {
  it("flags only lines above the fair amount and sums the overcharge", () => {
    const { lines } = getSampleQuote();
    const summary = summarizeQuote(lines);
    expect(summary.flaggedLines.map((line) => line.id)).toEqual([
      "insurance",
      "accessories",
      "handling",
    ]);
    expect(summary.overcharge).toBe(
      summary.flaggedLines.reduce((sum, line) => sum + overchargeFor(line), 0),
    );
    expect(summary.dealerTotal).toBe(lines.reduce((sum, line) => sum + line.dealerAmount, 0));
  });

  it("ignores rounding differences under ₹500", () => {
    const line = { ...getSampleQuote().lines[0]!, dealerAmount: 1_525_400, fairAmount: 1_525_000 };
    expect(overchargeFor(line)).toBe(0);
  });
});

describe("groupByBucket", () => {
  it("orders buckets fixed → range → optional", () => {
    expect(groupByBucket(calculateFairPrice().lines).map((group) => group.bucket)).toEqual([
      "fixed",
      "range",
      "optional",
    ]);
  });
});

describe("services", () => {
  it("rejects an invalid pincode", async () => {
    await expect(
      getFairPrice({
        variantId: "thar-lx-4wd-at",
        pincode: "123",
        ownerType: "individual",
        payment: "loan",
      }),
    ).rejects.toThrow(/pincode/);
  });

  it("returns showrooms within the radius, cheapest first", async () => {
    const { showrooms } = await getShowroomComparison({ radiusKm: 10 });
    expect(showrooms.every((showroom) => showroom.distanceKm <= 10)).toBe(true);
    const prices = showrooms.map((showroom) => showroom.effectivePrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it("scales showroom prices to the chosen variant", () => {
    const thar = rankShowrooms("thar-lx-4wd-at")[0]!;
    const nexon = rankShowrooms("nexon-creative-plus")[0]!;
    expect(nexon.effectivePrice).toBeLessThan(thar.effectivePrice);
  });

  it("pre-fills a quote for the chosen car", () => {
    const nexon = getQuoteForVariant("nexon-creative-plus");
    expect(nexon.fair.variantId).toBe("nexon-creative-plus");
    const nexonTotal = summarizeQuote(nexon.lines).dealerTotal;
    expect(nexonTotal).toBeLessThan(summarizeQuote(getSampleQuote().lines).dealerTotal);
  });
});
