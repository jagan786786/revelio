import { describe, expect, it } from "vitest";

import {
  byModel,
  carHref,
  filterCars,
  NO_FILTERS,
  priceOf,
  sortModels,
  usedFilters,
} from "@/features/cars/lib/cars";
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

describe("the order of the models", () => {
  const order = (sort: Parameters<typeof sortModels>[1], near: Record<string, number> = {}) =>
    sortModels(byModel(all), sort, (brand) => near[brand] ?? null).map(({ key }) => key);

  it("is by price, either way", () => {
    expect(order("lowest")).toEqual(["Tata Nexon", "Hyundai Creta", "Tata Nexon EV"]);
    expect(order("highest")).toEqual(["Tata Nexon EV", "Hyundai Creta", "Tata Nexon"]);
  });

  it("is by the nearest showroom, then by price, with brands that have none last", () => {
    expect(order("nearest", { Hyundai: 2 })).toEqual([
      ...["Hyundai Creta", "Tata Nexon", "Tata Nexon EV"],
    ]);
    expect(order("nearest", { Hyundai: 2, Tata: 1 })).toEqual([
      ...["Tata Nexon", "Tata Nexon EV", "Hyundai Creta"],
    ]);
    expect(order("nearest")).toEqual(order("lowest"));
  });
});

it("says which filters are in use, each with the change that takes it off", () => {
  expect(usedFilters(NO_FILTERS)).toEqual([]);
  const filters = { q: " creta ", brand: "Hyundai", fuel: "cng", from: 1_000_000, to: 1_500_000 };
  const used = usedFilters(filters);
  expect(used.map(({ label }) => label)).toEqual([
    ...["“creta”", "Hyundai", "CNG", "₹10 lakh to ₹15 lakh"],
  ]);
  expect(Object.assign({ ...filters }, ...used.map(({ without }) => without))).toEqual(NO_FILTERS);
  expect(usedFilters({ ...NO_FILTERS, to: 1_500_000 })[0]?.label).toBe("Up to ₹15 lakh");
  expect(usedFilters({ ...NO_FILTERS, from: 1_500_000 })[0]?.label).toBe("From ₹15 lakh");
});

it("names one price: the middle of the fair range", () => {
  expect(priceOf({ fairLow: 1_378_900, fairHigh: 1_401_300 })).toBe(1_390_100);
});

it("keeps an odd id inside its part of the address", () => {
  expect(carHref("a/b?c")).toBe("/cars/a%2Fb%3Fc");
});
