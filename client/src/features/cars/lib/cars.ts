import { routes } from "@/config/navigation";
import { bodyLabel, fuelLabel, gearboxLabel } from "@/lib/car-labels";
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

/** Every value there is, once, in the order of the alphabet. */
export const distinct = <T extends string>(values: readonly (T | undefined)[]): T[] =>
  [...new Set(values.filter((value) => value !== undefined))].sort();
