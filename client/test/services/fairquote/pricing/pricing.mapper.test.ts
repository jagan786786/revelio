import { describe, expect, it } from "vitest";
import { input, tharResponse } from "@/services/fairquote/pricing/testing/fair-price";
import { toFairPrice } from "@/services/fairquote/pricing/pricing.mapper";

describe("toFairPrice", () => {
  it("converts paise to rupees and keeps every fixed line", () => {
    const price = toFairPrice(tharResponse, input.pincode);

    expect(price.variant.name).toBe("Mahindra Thar LX 4WD AT");
    expect(price.variant.exShowroom).toBe(1_525_000);
    expect(price.fixedTotal).toBe(1_789_250);
    expect(price.fairLow).toBe(1_827_223);
    expect(price.fairHigh).toBe(1_833_323);
    expect(price.lines.filter((line) => line.bucket === "fixed").map((line) => line.id)).toEqual([
      "ex_showroom",
      "road_tax",
      "road_safety_cess",
    ]);
    expect(price.sourceNote).toContain("Kondapur, TG-07");
  });

  it("prices dealer add-ons at a fair ₹0", () => {
    const price = toFairPrice(tharResponse, input.pincode);
    const optional = price.lines.filter((line) => line.bucket === "optional");

    expect(optional.length).toBeGreaterThan(0);
    expect(optional.every((line) => line.fairAmount === 0)).toBe(true);
  });
});
