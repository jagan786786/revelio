import { describe, expect, it } from "vitest";

import { cars } from "./fairquote-data";
import { calculateFairPrice, getFairPrice, getShowroomComparison, shortRupees } from "./fairquote";

describe("calculateFairPrice", () => {
  it("applies Telangana fixed charges to the ex-showroom price", () => {
    const price = calculateFairPrice("thar-lx-4wd-at", "500084", "individual", true);
    const ex = 1_525_000;
    const expectedFixed =
      ex + Math.round(ex * 0.15) + Math.round(ex * 0.0075) + Math.round(ex * 0.01) + 1_500;
    expect(price.fixedTotal).toBe(expectedFixed);
    expect(price.fairLow).toBeLessThan(price.fairHigh);
  });

  it("drops hypothecation for cash buyers and TCS under ₹10 lakh", () => {
    const cash = calculateFairPrice("thar-lx-4wd-at", "500084", "individual", false);
    expect(cash.lines.find((line) => line.id === "hypothecation")?.fairAmount).toBe(0);

    const cheap = { ...cars[2]!, exShowroom: 900_000 };
    cars.push({ ...cheap, id: "test-cheap" });
    const price = calculateFairPrice("test-cheap");
    expect(price.lines.find((line) => line.id === "tcs")?.fairAmount).toBe(0);
    cars.pop();
  });

  it("treats optional add-ons as ₹0 fair amount", () => {
    const price = calculateFairPrice();
    for (const line of price.lines.filter((item) => item.bucket === "optional")) {
      expect(line.fairAmount).toBe(0);
    }
  });
});

describe("services", () => {
  it("rejects an invalid pincode", async () => {
    await expect(getFairPrice("thar-lx-4wd-at", "123", "individual", true)).rejects.toThrow(
      /pincode/,
    );
  });

  it("returns showrooms within the radius sorted by price", async () => {
    const { showrooms } = await getShowroomComparison("thar-lx-4wd-at", 17.46, 78.36, 10);
    expect(showrooms.every((showroom) => showroom.distanceKm <= 10)).toBe(true);
    const prices = showrooms.map((showroom) => showroom.effectivePrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it("formats lakhs compactly", () => {
    expect(shortRupees(1_820_000)).toBe("₹18.2 L");
  });
});
