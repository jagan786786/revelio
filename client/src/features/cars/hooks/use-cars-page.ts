"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAsArrayOf, parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { usePlace } from "@/features/place";
import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import { carsOnSaleQuery } from "@/services/fairquote";
import { anyPhoto, byModel, distinct, filterCars, type CarFilters } from "../lib/cars";
import { MOST_CARS } from "../lib/compare";
import { useBrandShowrooms } from "./use-brand-showrooms";

/** Every car near the buyer. The filters and the cars picked to compare are in the address. */
export function useCarsPage() {
  const purchase = useLinkedPurchase();
  const link = useKeepPurchase();
  const { place } = usePlace();
  const { data, error, refetch } = useQuery(carsOnSaleQuery(purchase));
  const nearBrand = useBrandShowrooms(purchase.pincode);
  const [params, setParams] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      brand: parseAsString,
      fuel: parseAsString,
      from: parseAsInteger,
      to: parseAsInteger,
      compare: parseAsArrayOf(parseAsString).withDefault([]),
    },
    { history: "replace", scroll: false, startTransition },
  );
  const { compare, ...filters } = params;
  const all = data?.cars ?? [];
  const shown = filterCars(all, filters);
  const picked = all.filter(({ variant }) => compare.includes(variant.id)).slice(0, MOST_CARS);

  return {
    link,
    loading: !data && !error,
    error: data ? null : error,
    retry: () => void refetch(),
    placeName: data?.locality ?? place?.locality ?? "",
    filters: filters satisfies CarFilters,
    setFilters: (change: Partial<CarFilters>) => void setParams(change),
    clearFilters: () => void setParams({ q: null, brand: null, fuel: null, from: null, to: null }),
    filtered: Object.values(filters).some((value) => value !== null && value !== ""),
    brands: distinct(all.map(({ variant }) => variant.brand)),
    fuels: distinct(all.map(({ variant }) => variant.fuel)),
    models: byModel(shown),
    count: shown.length,
    photos: anyPhoto(all),
    nearBrand,
    picked,
    full: picked.length >= MOST_CARS,
    toggle: (variantId: string) =>
      void setParams({
        compare: compare.includes(variantId)
          ? compare.filter((id) => id !== variantId)
          : [...picked.map(({ variant }) => variant.id), variantId],
      }),
    clearPicked: () => void setParams({ compare: null }),
  };
}
export type CarsPageState = ReturnType<typeof useCarsPage>;
