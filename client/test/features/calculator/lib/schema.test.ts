import { describe, expect, it } from "vitest";

import { defaultFairPriceInput } from "@/services/fairquote/testing/sample-pricing";
import { calculatorSchema } from "@/features/calculator/lib/schema";

describe("calculatorSchema", () => {
  it("accepts the default calculator input", () => {
    expect(calculatorSchema.safeParse(defaultFairPriceInput).success).toBe(true);
  });

  it("rejects a short pincode with a helpful message", () => {
    const result = calculatorSchema.safeParse({ ...defaultFairPriceInput, pincode: "123" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Enter a valid 6-digit pincode.");
  });

  it("rejects an unknown payment mode", () => {
    expect(
      calculatorSchema.safeParse({ ...defaultFairPriceInput, payment: "crypto" }).success,
    ).toBe(false);
  });
});
