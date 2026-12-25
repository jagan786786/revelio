import { describe, expect, it } from "vitest";

import { fuelOf } from "@/features/costs/lib/fuels";
import { findProblems, startingInputs, toQuestion } from "@/features/costs/lib/inputs";

describe("the figures for a loan and running costs", () => {
  const start = startingInputs(12_00_000);

  it("start usable once there is a price", () => {
    expect(findProblems(start)).toEqual({});
    expect(Object.keys(findProblems(startingInputs(0)))).toEqual(["price"]);
  });

  it.each([
    ["years", { years: 0 }],
    ["years", { years: 2.3 }],
    ["downPayment", { downPayment: 12_00_001 }],
    ["annualRatePercent", { annualRatePercent: 41 }],
    ["kmPerUnit", { kmPerUnit: 0 }],
    ["kmPerYear", { kmPerYear: 99 }],
    ["resalePercent", { resalePercent: 101 }],
  ])("says what is wrong with %s", (field, over) => {
    expect(Object.keys(findProblems({ ...start, ...over }))).toEqual([field]);
  });

  it("follow the car's fuel; a hybrid takes petrol", () => {
    expect(startingInputs(1, fuelOf("diesel")).fuel).toBe("diesel");
    expect(fuelOf("hybrid")).toBe("petrol");
    expect(fuelOf(undefined)).toBe("petrol");
  });

  it("takes half years", () => {
    expect(toQuestion({ ...start, years: 2.5 }).loan.months).toBe(30);
  });
});
