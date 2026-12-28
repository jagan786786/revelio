import { describe, expect, it } from "vitest";

import {
  bestOf,
  compareRows,
  inShort,
  splitRows,
  titleOf,
  type Compared,
} from "@/features/cars/lib/compare";
import { aCar } from "../a-car";

const beside = (car: Compared["car"], more: Partial<Compared> = {}): Compared => ({
  ...{ car, monthly: null, nearestKm: null, lowestQuote: null },
  ...more,
});
const creta = aCar({
  ...{ id: "creta", brand: "Hyundai", model: "Creta", variant: "E", price: 1_360_000 },
  details: { bootLitres: 433, mileage: 17.4 },
});
const nexon = aCar({
  ...{ id: "nexon", brand: "Tata", model: "Nexon", variant: "Creative+", price: 1_306_000 },
  details: { bootLitres: 382, mileage: 17.4 },
});
const ev = aCar({
  ...{ id: "ev", brand: "Tata", model: "Nexon EV", variant: "45", price: 1_530_000 },
  fuel: "electric",
  details: { rangeKm: 489 },
});
const row = (cars: Compared[], label: string) =>
  compareRows(cars).find((one) => one.label === label)?.cells;

describe("the better figure", () => {
  it.each([
    [[3, 1, 2], "less", 1],
    [[3, 1, 2], "more", 3],
    [[3, null, 2], "less", 2],
    [[3, null, null], "less", null], // nothing to compare it with
    [[2, 2], "less", null],
    [[3, 1], null, null],
  ] as const)("of %o, %s is better: %o", (values, better, best) => {
    expect(bestOf(values, better)).toBe(best);
  });
});

describe("the table", () => {
  it("marks the lower price and the larger boot, and not two figures that are the same", () => {
    const cars = [beside(creta, { monthly: 22_585 }), beside(nexon, { monthly: 21_688 })];
    expect(row(cars, "Fair on-road price")).toEqual([
      { text: "₹13.60 lakh", best: false },
      { text: "₹13.06 lakh", best: true },
    ]);
    expect(row(cars, "Loan, a month")?.map(({ best }) => best)).toEqual([false, true]);
    expect(row(cars, "Boot space")?.map(({ best }) => best)).toEqual([true, false]);
    expect(row(cars, "Mileage")?.map(({ best }) => best)).toEqual([false, false]);
  });

  it("doesn't call a petrol car's mileage better or worse than an electric one's range", () => {
    expect(row([beside(creta), beside(ev)], "Mileage")).toEqual([
      { text: "17.4 km/l", best: false },
      { text: "489 km on a charge", best: false },
    ]);
  });

  it("says what isn't known, and leaves out what is known for none of them", () => {
    const { shown, unknown } = splitRows(compareRows([beside(creta), beside(ev)]));
    const boot = shown.find(({ label }) => label === "Boot space");
    expect(boot?.cells[1]?.text).toBe("Not known yet");
    expect(shown.map(({ label }) => label)).not.toContain("Engine");
    expect(unknown).toEqual(expect.arrayContaining(["engine", "power", "seats", "airbags"]));
    // "No showroom" and "no quote" are answers, so they stay.
    expect(shown.map(({ label }) => label)).toContain("Lowest quote near you");
  });
});

describe("in short", () => {
  it("says which one is cheaper and which one has the largest boot", () => {
    expect(inShort([beside(creta), beside(nexon)])).toBe(
      "the Nexon costs ₹54,000 less on the road than the Creta. The Creta has the largest boot, 433 litres.",
    );
  });
  it("tells two variants of a model apart", () => {
    const sx = aCar({
      id: "sx",
      brand: "Hyundai",
      model: "Creta",
      variant: "SX",
      price: 1_500_000,
    });
    expect(inShort([beside(creta), beside(sx)])).toBe(
      "the E costs ₹1,40,000 less on the road than the SX.",
    );
  });
  it("has nothing to say about one car", () => expect(inShort([beside(creta)])).toBeNull());
});

it("is named after its cars", () => {
  expect(titleOf([creta])).toBe("Creta");
  expect(titleOf([creta, nexon, ev])).toBe("Creta, Nexon or Nexon EV");
  expect(titleOf([creta, { ...creta, variant: { ...creta.variant, variant: "SX" } }])).toBe(
    "Creta E or Creta SX",
  );
});
