import { describe, expect, it } from "vitest";
import {
  basisPoints,
  formatPaise,
  formatRate,
  paise,
  percentOf,
  roundToRupee,
  rupees,
  sum,
} from "../../../src/shared/utils/money.js";

describe("percentOf", () => {
  it.each([
    ["whole percent", rupees(10_00_000), 1_400, rupees(1_40_000)],
    ["fractional percent", rupees(16_95_000), 249, 4_220_550],
    ["half rounds away from zero", paise(1), 5_000, 1],
    ["below half rounds down", paise(1), 4_999, 0],
    ["zero rate", rupees(5_00_000), 0, 0],
    ["negative amount", paise(-1), 5_000, -1],
  ])("%s", (_name, amount, rate, expected) => {
    expect(percentOf(amount, basisPoints(rate))).toBe(expected);
  });
});

describe("roundToRupee", () => {
  it.each([
    [12_349, 12_300],
    [12_350, 12_400],
    [12_300, 12_300],
    [-12_350, -12_400],
  ])("%i paise → %i paise", (input, expected) => {
    expect(roundToRupee(paise(input))).toBe(expected);
  });
});

describe("constructors reject values that are not whole units", () => {
  it("rejects fractional paise", () => {
    expect(() => paise(10.5)).toThrow(RangeError);
  });

  it("rejects negative or fractional rates", () => {
    expect(() => basisPoints(-1)).toThrow(RangeError);
    expect(() => basisPoints(2.5)).toThrow(RangeError);
  });
});

describe("formatting", () => {
  it("groups digits the Indian way", () => {
    expect(formatPaise(rupees(12_34_567))).toBe("₹12,34,567");
    expect(formatPaise(paise(150_050))).toBe("₹1,500.5");
    expect(formatPaise(rupees(-1_500))).toBe("-₹1,500");
  });

  it("prints rates without trailing zeros", () => {
    expect(formatRate(basisPoints(1_400))).toBe("14%");
    expect(formatRate(basisPoints(249))).toBe("2.49%");
  });
});

it("sums paise", () => {
  expect(sum([rupees(1), paise(50)])).toBe(150);
  expect(sum([])).toBe(0);
});
