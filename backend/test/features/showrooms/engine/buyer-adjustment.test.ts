import { describe, expect, it } from "vitest";
import {
  adjustFor,
  chargeDifferences,
} from "../../../../src/features/showrooms/engine/buyer-adjustment.js";
import { charges, fairPrice } from "../../../../src/features/showrooms/testing/offer-fixtures.js";
import { rupees } from "../../../../src/shared/utils/money.js";

const taxed = (roadTax: number) => {
  const fair = fairPrice();
  return {
    ...fair,
    fixedLines: fair.fixedLines.map((line) =>
      line.component === "road_tax" ? { ...line, amount: rupees(roadTax) } : line,
    ),
  };
};
// The Thar, ₹15,25,000: 18% for a first car, 20% for a second.
const fairs = { individual: taxed(2_74_500), individual_additional: taxed(3_05_000) };
const taxOf = (lines: { code: string; amount: number }[]) =>
  lines.find((line) => line.code === "road_tax")?.amount;

describe("a quote made for another kind of buyer", () => {
  it("changes by the difference in road tax, and nothing else", () => {
    const quote = { ownerType: "individual" as const, charges: charges({ handling: 10_000 }) };
    const { charges: adjusted, adjustment } = adjustFor(
      quote,
      chargeDifferences(fairs, "individual_additional"),
    );
    expect(taxOf(adjusted)).toBe(rupees(3_05_000));
    const others = (lines: typeof adjusted) => lines.filter((line) => line.code !== "road_tax");
    expect(others(adjusted)).toEqual(others(quote.charges));
    expect(adjustment).toEqual({
      quotedFor: "individual",
      lines: [
        {
          code: "road_tax",
          label: "Road tax (lifetime)",
          quoted: rupees(2_74_500),
          amount: rupees(3_05_000),
        },
      ],
    });
  });

  it("keeps what the showroom put on top of the tax", () => {
    const quote = { ownerType: "individual" as const, charges: charges({ road_tax: 2_80_000 }) };
    const differences = chargeDifferences(fairs, "individual_additional");
    expect(taxOf(adjustFor(quote, differences).charges)).toBe(rupees(3_10_500));
  });

  it("works the other way round, and never goes below zero", () => {
    const differences = chargeDifferences(fairs, "individual");
    const quoted = (roadTax: number) => ({
      ownerType: "individual_additional" as const,
      charges: charges({ road_tax: roadTax }),
    });
    expect(taxOf(adjustFor(quoted(3_05_000), differences).charges)).toBe(rupees(2_74_500));
    expect(taxOf(adjustFor(quoted(10_000), differences).charges)).toBe(0);
  });

  it("adds what only this buyer pays, but not what the quote should have had", () => {
    const code = "road_safety_cess";
    const withoutCess = {
      ...fairs.individual,
      fixedLines: fairs.individual.fixedLines.filter((line) => line.component !== code),
    };
    const cessOf = (theirs: typeof withoutCess) => {
      const differences = chargeDifferences(
        { ...fairs, individual: theirs },
        "individual_additional",
      );
      const quote = { ownerType: "individual" as const, charges: charges({ [code]: null }) };
      return adjustFor(quote, differences).charges.find((line) => line.code === code)?.amount;
    };
    expect(cessOf(withoutCess)).toBe(rupees(5_000));
    expect(cessOf(fairs.individual)).toBeUndefined();
  });

  it("leaves a quote for this very buyer alone, and one without the charge incomplete", () => {
    const differences = chargeDifferences(fairs, "individual_additional");
    const own = { ownerType: "individual_additional" as const, charges: charges() };
    expect(adjustFor(own, differences)).toEqual({ charges: own.charges, adjustment: null });
    const without = { ownerType: "individual" as const, charges: charges({ road_tax: null }) };
    expect(adjustFor(without, differences)).toEqual({
      charges: without.charges,
      adjustment: null,
    });
  });
});
