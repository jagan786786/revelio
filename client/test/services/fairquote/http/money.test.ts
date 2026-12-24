import { describe, expect, it } from "vitest";
import { toPaise, toRupees } from "@/services/fairquote/http/money";

describe("toRupees", () => {
  it.each([
    [1_525_000_00, 15_25_000],
    [0, 0],
    [-5_000_00, -5_000],
  ])("reads %i paise as %i rupees", (paise, rupees) => {
    expect(toRupees(paise)).toBe(rupees);
  });

  it("rounds a part-rupee amount to the nearest rupee", () => {
    expect(toRupees(12_349)).toBe(123);
    expect(toRupees(12_350)).toBe(124);
  });
});

describe("toPaise", () => {
  it.each([
    [15_25_000, 1_525_000_00],
    [0, 0],
    [-5_000, -5_000_00],
  ])("sends %i rupees as %i paise", (rupees, paise) => {
    expect(toPaise(rupees)).toBe(paise);
  });

  it("never sends a fraction of a paisa, whatever was typed", () => {
    expect(toPaise(1234.567)).toBe(123_457);
    expect(Number.isInteger(toPaise(0.001))).toBe(true);
  });
});

describe("round trip", () => {
  it.each([0, 1, 599, 15_25_000])("keeps a whole-rupee amount unchanged (%i)", (rupees) => {
    expect(toRupees(toPaise(rupees))).toBe(rupees);
  });
});
