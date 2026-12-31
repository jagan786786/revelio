import { routes } from "@/config/navigation";
import { bodyLabel, fuelLabel, gearboxLabel } from "@/lib/car-labels";
import { formatCarPrice } from "@/lib/format";
import type { CarOnSale } from "@/services/fairquote";

/** One figure for a car: the middle of its fair range. The page about the car shows the range. */
export const priceOf = ({ fairLow, fairHigh }: Pick<CarOnSale, "fairLow" | "fairHigh">) =>
  Math.round((fairLow + fairHigh) / 2);

/** Whether to leave room for photos: with none at all, a list reads better without empty frames. */
export const anyPhoto = (cars: readonly CarOnSale[]) => cars.some(({ photo }) => photo !== null);

export const carHref = (variantId: string) => `${routes.cars}/${encodeURIComponent(variantId)}`;
export const compareHref = (variantIds: readonly string[]) =>
  `${routes.compareCars}?cars=${variantIds.map(encodeURIComponent).join(",")}`;

/** A model with its variants, cheapest first. */
export type CarModel = { key: string; brand: string; model: string; cars: CarOnSale[] };

/** Models in the order of their cheapest car, given cars cheapest first. */
export function byModel(cars: readonly CarOnSale[]): CarModel[] {
  const models = new Map<string, CarModel>();
  for (const car of cars) {
    const { brand, model } = car.variant;
    const key = `${brand} ${model}`;
    const known = models.get(key);
    if (known) known.cars.push(car);
    else models.set(key, { key, brand, model, cars: [car] });
  }
  return [...models.values()];
}

export const SORTS = ["lowest", "highest", "nearest"] as const;
export type Sort = (typeof SORTS)[number];

/** Models in another order, given the lowest price first. Brands with no showroom near come last. */
export function sortModels(
  models: readonly CarModel[],
  sort: Sort,
  nearestKm: (brand: string) => number | null,
): CarModel[] {
  if (sort === "highest") return [...models].reverse();
  if (sort === "lowest") return [...models];
  const far = ({ brand }: CarModel) => nearestKm(brand) ?? Number.POSITIVE_INFINITY;
  // Not a subtraction: two brands with none near would give NaN. Equal ones stay by price.
  return [...models].sort((a, b) => (far(a) === far(b) ? 0 : far(a) < far(b) ? -1 : 1));
}

/** What kind of car it is, in a few words: "SUV, diesel, automatic", or "petrol or CNG". */
export function factsOf(cars: readonly CarOnSale[]): string {
  const either = (labels: (string | null | undefined)[]) =>
    distinct(labels.map((label) => label ?? undefined)).join(" or ");
  const words = [
    either(cars.map(({ details }) => details?.bodyType && bodyLabel[details.bodyType])),
    either(cars.map(({ variant: { fuel } }) => fuel && fuelLabel[fuel])),
    either(cars.map(({ variant: { transmission: gears } }) => gears && gearboxLabel[gears])),
  ].filter(Boolean);
  return words.join(", ");
}

export type CarFilters = {
  /** Typed: any part of brand, model or variant, in any order. */
  q: string;
  brand: string | null;
  fuel: string | null;
  /** On-road, in rupees. */
  from: number | null;
  to: number | null;
};
export const NO_FILTERS: CarFilters = { q: "", brand: null, fuel: null, from: null, to: null };

export function filterCars(cars: readonly CarOnSale[], filters: CarFilters): CarOnSale[] {
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  return cars.filter((car) => {
    const { brand, fuel, name } = car.variant;
    const price = priceOf(car);
    return (
      (filters.brand === null || brand === filters.brand) &&
      (filters.fuel === null || fuel === filters.fuel) &&
      (filters.from === null || price >= filters.from) &&
      (filters.to === null || price <= filters.to) &&
      words.every((word) => name.toLowerCase().includes(word))
    );
  });
}

/** A filter in use, as it is shown, and the change that takes it away. */
export type UsedFilter = { label: string; without: Partial<CarFilters> };

export function usedFilters({ q, brand, fuel, from, to }: CarFilters): UsedFilter[] {
  const used: UsedFilter[] = [];
  if (q.trim() !== "") used.push({ label: `“${q.trim()}”`, without: { q: "" } });
  if (brand !== null) used.push({ label: brand, without: { brand: null } });
  if (fuel !== null) used.push({ label: fuelLabel[fuel as Fuel] ?? fuel, without: { fuel: null } });
  if (from !== null || to !== null)
    used.push({ label: sayPrices(from, to), without: { from: null, to: null } });
  return used;
}
type Fuel = keyof typeof fuelLabel;
/** "₹15 lakh": a filter is a round figure, so without the ".00". */
const sayRound = (price: number) => formatCarPrice(price).replace(".00 ", " ");
const sayPrices = (from: number | null, to: number | null) =>
  from === null
    ? `Up to ${sayRound(to!)}`
    : to === null
      ? `From ${sayRound(from)}`
      : `${sayRound(from)} to ${sayRound(to)}`;

/** Every value there is, once, in the order of the alphabet. */
export const distinct = <T extends string>(values: readonly (T | undefined)[]): T[] =>
  [...new Set(values.filter((value) => value !== undefined))].sort();
