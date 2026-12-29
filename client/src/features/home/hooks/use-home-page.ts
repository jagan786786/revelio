"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import {
  anyPhoto,
  byModel,
  filterCars,
  NO_FILTERS,
  priceOf,
  useBrandShowrooms,
  type CarModel,
} from "@/features/cars";
import { usePlace } from "@/features/place";
import { usePurchase } from "@/features/purchase";
import { modelsAt } from "@/features/showrooms";
import { carsOnSaleQuery, isNotCovered, nearbyShowroomsQuery } from "@/services/fairquote";
import { BUDGETS, type BudgetId } from "../lib/budgets";

/** Models on the front page; the rest are one press away. */
const SHOWN = 8;
/** What a new visitor compares, when we have them; else simply the cheapest ones. */
const BESIDE = 3;

/** One model of each brand first, so that three brands stand side by side where there are three. */
export function threeToCompare(models: readonly CarModel[]): CarModel[] {
  const brands = new Set<string>();
  const first = models.filter(({ brand }) => !brands.has(brand) && brands.add(brand));
  const rest = models.filter((model) => !first.includes(model));
  return [...first, ...rest].slice(0, BESIDE);
}

/**
 * The car at the top of the page: from the middle, so neither the cheapest nor the dearest, and one we
 * can show if there is any.
 */
export function heroOf(models: readonly CarModel[]): CarModel | null {
  const pictured = models.filter(({ cars }) => anyPhoto(cars));
  const from = pictured.length > 0 ? pictured : models;
  return from[Math.floor(from.length / 2)] ?? null;
}

export type Brand = { name: string; models: number; from: number };
/** Every brand with a price here, in the order of the alphabet, and what its cheapest car costs. */
export function brandsOf(models: readonly CarModel[]): Brand[] {
  const brands = new Map<string, Brand>();
  for (const { brand, cars } of models) {
    const from = Math.min(...cars.map(priceOf));
    const known = brands.get(brand);
    brands.set(brand, {
      name: brand,
      models: (known?.models ?? 0) + 1,
      from: Math.min(known?.from ?? from, from),
    });
  }
  return [...brands.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The front page: what there is near the buyer, once we know where they are. */
export function useHomePage() {
  const { isLoaded, pincode, place, choose } = usePlace();
  const { ownerType, payment } = usePurchase();
  const cars = useQuery(carsOnSaleQuery({ pincode: pincode ?? "", ownerType, payment }));
  const nearby = useQuery(nearbyShowroomsQuery(pincode ?? ""));
  const nearBrand = useBrandShowrooms(pincode ?? "");
  const [budget, setBudget] = useState<BudgetId>("any");
  const { from, to } = BUDGETS.find(({ id }) => id === budget) ?? BUDGETS[0];

  const all = cars.data?.cars ?? [];
  const models = byModel(all);
  const shown = byModel(filterCars(all, { ...NO_FILTERS, from, to }));
  const none = isNotCovered(cars.error) || cars.data?.cars.length === 0;
  const status = () => {
    if (!isLoaded) return "loading" as const;
    if (pincode === null) return "no-place" as const;
    if (none) return "no-prices" as const;
    if (cars.data) return "ready" as const;
    return cars.isError ? ("failed" as const) : ("loading" as const);
  };
  return {
    status: status(),
    choose,
    retry: () => void cars.refetch(),
    placeName: cars.data?.locality ?? place?.locality ?? "",
    stateName: place?.stateName ?? "your state",
    budget,
    setBudget,
    shown: shown.slice(0, SHOWN),
    more: shown.length - SHOWN,
    photos: anyPhoto(all),
    /** To see what is behind an advert's price; the one it starts with. */
    models: models.slice(0, SHOWN),
    hero: heroOf(models.slice(0, SHOWN)),
    beside: threeToCompare(models),
    nearBrand,
    brands: brandsOf(models),
    /** Nearest first. */
    showrooms: (nearby.data ?? []).map((one) => ({ nearby: one, cars: modelsAt(one, all) })),
  };
}
export type HomePageState = ReturnType<typeof useHomePage>;
