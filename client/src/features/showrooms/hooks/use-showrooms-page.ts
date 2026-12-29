"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { usePlace } from "@/features/place";
import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import { carsOnSaleQuery, NEARBY_KM, nearbyShowroomsQuery } from "@/services/fairquote";
import { modelsAt } from "../lib/showroom";

/** Showrooms near the buyer, of every brand or of one. */
export function useShowroomsPage() {
  const purchase = useLinkedPurchase();
  const link = useKeepPurchase();
  const { place } = usePlace();
  const { data, error, refetch } = useQuery(nearbyShowroomsQuery(purchase.pincode));
  // Only for the names of the cars: without them the list says how many there are.
  const cars = useQuery(carsOnSaleQuery(purchase));
  const [{ brand, view }, setParams] = useQueryStates(
    {
      brand: parseAsString,
      view: parseAsStringLiteral(["list", "map"] as const).withDefault("list"),
    },
    { history: "replace", scroll: false, startTransition },
  );
  const all = data ?? [];
  return {
    link,
    loading: !data && !error,
    error: data ? null : error,
    retry: () => void refetch(),
    placeName: place?.locality ?? "",
    radiusKm: NEARBY_KM,
    /** Every brand there is near the buyer, with how many showrooms of it. */
    brands: [...new Set(all.map(({ showroom }) => showroom.brand))].sort().map((name) => ({
      name,
      count: all.filter(({ showroom }) => showroom.brand === name).length,
    })),
    count: all.length,
    brand,
    setBrand: (next: string | null) => void setParams({ brand: next }),
    view,
    setView: (next: "list" | "map") => void setParams({ view: next }),
    showrooms: all
      .filter(({ showroom }) => brand === null || showroom.brand === brand)
      .map((nearby) => ({ nearby, cars: modelsAt(nearby, cars.data?.cars ?? []) })),
  };
}
export type ShowroomsPageState = ReturnType<typeof useShowroomsPage>;
