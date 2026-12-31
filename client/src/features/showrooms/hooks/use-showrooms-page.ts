"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { usePlace } from "@/features/place";
import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import { useNow } from "@/hooks/use-now";
import { carsOnSaleQuery, NEARBY_KM, nearbyShowroomsQuery } from "@/services/fairquote";
import { modelsAt, openAt } from "../lib/showroom";

/** Showrooms near the buyer, of every brand or of one. */
export function useShowroomsPage() {
  const purchase = useLinkedPurchase();
  const link = useKeepPurchase();
  const { place } = usePlace();
  const { data, error, refetch } = useQuery(nearbyShowroomsQuery(purchase.pincode));
  // Only for the names of the cars: without them the list says how many there are.
  const cars = useQuery(carsOnSaleQuery(purchase));
  const [{ brand, open, view }, setParams] = useQueryStates(
    {
      brand: parseAsString,
      open: parseAsBoolean.withDefault(false),
      view: parseAsStringLiteral(["list", "map"] as const).withDefault("list"),
    },
    { history: "replace", scroll: false, startTransition },
  );
  const now = useNow();
  const all = data ?? [];
  const ofBrand = all.filter(({ showroom }) => brand === null || showroom.brand === brand);
  const openOnes = ofBrand.filter(({ showroom }) => openAt(showroom, now) === true);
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
    /** Only those that are open at this moment. */
    openOnly: open,
    setOpenOnly: (next: boolean) => void setParams({ open: next }),
    openCount: openOnes.length,
    /** Left out by "Open now" because their hours don't say it for sure. */
    unsure: ofBrand.filter(({ showroom }) => openAt(showroom, now) === null).length,
    view,
    setView: (next: "list" | "map") => void setParams({ view: next }),
    showrooms: (open ? openOnes : ofBrand).map((nearby) => ({
      ...{ nearby, cars: modelsAt(nearby, cars.data?.cars ?? []) },
    })),
  };
}
export type ShowroomsPageState = ReturnType<typeof useShowroomsPage>;
