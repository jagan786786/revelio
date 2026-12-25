import { expect, it } from "vitest";
import { estimateOwnership } from "../../../../src/features/ownership-cost/engine/ownership-cost.js";
import { basisPoints, rupees } from "../../../../src/shared/utils/money.js";

it("counts the price once, adds interest and running costs, takes off the resale value", () => {
  const cost = estimateOwnership({
    purchase: rupees(12_00_000),
    loanInterest: rupees(1_50_000),
    kmPerYear: 10_000,
    kmPerUnit: 20,
    pricePerUnit: rupees(100),
    insurancePerYear: rupees(30_000),
    servicingPerYear: rupees(8_000),
    resaleShare: basisPoints(5_000),
  });
  expect(cost).toMatchObject({
    energy: rupees(2_50_000), // 50,000 km ÷ 20 × ₹100
    insurance: rupees(1_20_000), // four renewals: the first year is in the price
    servicing: rupees(40_000),
    resale: rupees(6_00_000),
    total: rupees(12_00_000 + 1_50_000 + 2_50_000 + 1_20_000 + 40_000 - 6_00_000),
  });
  expect(cost.perKm).toBe(rupees(23.2));
});
