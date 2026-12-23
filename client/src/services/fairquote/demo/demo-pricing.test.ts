import { describe, expect, it } from "vitest";

import {
  getFairPrice,
  getQuoteForVariant,
  getSampleQuote,
  getShowroomComparison,
  rankShowrooms,
} from "@/services/fairquote/fairquote.service";
import { cars } from "./demo-data";
import { roadTaxRate } from "./telangana-rules";
import { calculateFairPrice, groupByBucket, overchargeFor, summarizeQuote } from "./demo-pricing";

describe("calculateFairPrice", () => {
  it("matches the FairQuote API for the Thar in Kondapur on a loan", () => {
    // GET /v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084&ownerType=individual&paymentMode=loan
    const price = calculateFairPrice({ variantId: "thar-lx-4wd-at", payment: "loan" });
    expect(price.fixedTotal).toBe(1_823_150);
    expect(price.fairLow).toBe(1_861_123);
    expect(price.fairHigh).toBe(1_867_223);
  });

  it("applies the road-tax slab for the car's price", () => {
    const thar = calculateFairPrice({ variantId: "thar-lx-4wd-at" });
    expect(thar.lines.find((line) => line.id === "road-tax")).toMatchObject({
      label: "Road tax (18%)",
      fairAmount: 274_500,
    });
  });

  it("charges a second car, or a company, more road tax", () => {
    const taxFor = (ownerType: "individual_additional" | "company") =>
      calculateFairPrice({ ownerType }).lines.find((line) => line.id === "road-tax");
    expect(taxFor("individual_additional")).toMatchObject({
      label: "Road tax (20%)",
      fairAmount: 305_000,
    });
    expect(taxFor("company")?.fairAmount).toBe(305_000);
  });

  it("adds 2 points for a second car, and more for a company, above 50 lakh", () => {
    expect(roadTaxRate(6_000_000)).toBe(0.21);
    expect(roadTaxRate(6_000_000, "individual_additional")).toBe(0.23);
    expect(roadTaxRate(6_000_000, "company")).toBe(0.25);
    expect(roadTaxRate(4_999_999, "individual_additional")).toBe(0.22);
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

  it("never ranks a showroom below the fair price", () => {
    for (const car of cars) {
      const fair = calculateFairPrice({ variantId: car.id });
      for (const showroom of rankShowrooms(car.id)) {
        expect(showroom.effectivePrice).toBeGreaterThanOrEqual(fair.fairLow);
      }
    }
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
