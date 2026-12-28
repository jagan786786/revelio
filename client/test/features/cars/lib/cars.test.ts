import { describe, expect, it } from "vitest";

import { byModel, carHref, filterCars, NO_FILTERS, priceOf } from "@/features/cars/lib/cars";
import { aCar } from "../a-car";

const creta = aCar({
  id: "creta-e",
  brand: "Hyundai",
  model: "Creta",
  variant: "E",
  price: 1_360_000,
});
const cretaSx = aCar({
  id: "creta-sx",
  brand: "Hyundai",
  model: "Creta",
  variant: "SX",
  price: 1_850_000,
});
const nexon = aCar({
  id: "nexon",
  brand: "Tata",
  model: "Nexon",
  variant: "Smart",
  price: 890_000,
});
const ev = aCar({
  ...{ id: "nexon-ev", brand: "Tata", model: "Nexon EV", variant: "45", price: 1_530_000 },
  fuel: "electric",
});
const all = [nexon, creta, ev, cretaSx];
const ids = (cars: typeof all) => cars.map(({ variant }) => variant.id);

it("puts the variants of a model together, in the order of the cheapest", () => {
  expect(byModel(all).map(({ key, cars }) => [key, ids(cars)])).toEqual([
    ["Tata Nexon", ["nexon"]],
    ["Hyundai Creta", ["creta-e", "creta-sx"]],
    ["Tata Nexon EV", ["nexon-ev"]],
  ]);
});

describe("narrowing the cars", () => {
  it.each([
    [{ q: "creta" }, ["creta-e", "creta-sx"]],
    [{ q: " SX  hyundai " }, ["creta-sx"]],
    [{ q: "bmw" }, []],
    [{ brand: "Tata" }, ["nexon", "nexon-ev"]],
    [{ brand: "Tata", fuel: "electric" }, ["nexon-ev"]],
    [{ to: 1_000_000 }, ["nexon"]],
    [{ from: 1_000_000, to: 1_530_000 }, ["creta-e", "nexon-ev"]],
  ])("%o", (filters, expected) => {
    expect(ids(filterCars(all, { ...NO_FILTERS, ...filters }))).toEqual(expected);
  });
});

it("names one price: the middle of the fair range", () => {
  expect(priceOf({ fairLow: 1_378_900, fairHigh: 1_401_300 })).toBe(1_390_100);
});

it("keeps an odd id inside its part of the address", () => {
  expect(carHref("a/b?c")).toBe("/cars/a%2Fb%3Fc");
});
