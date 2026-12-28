"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { usePlace } from "@/features/place";
import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import { NEARBY_KM, nearbyShowroomsQuery } from "@/services/fairquote";

/** Showrooms near the buyer, of every brand or of one. */
export function useShowroomsPage() {
  const { pincode } = useLinkedPurchase();
  const link = useKeepPurchase();
  const { place } = usePlace();
  const { data, error, refetch } = useQuery(nearbyShowroomsQuery(pincode));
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
    brands: [...new Set(all.map(({ showroom }) => showroom.brand))].sort(),
    brand,
    setBrand: (next: string | null) => void setParams({ brand: next }),
    view,
    setView: (next: "list" | "map") => void setParams({ view: next }),
    showrooms: all.filter(({ showroom }) => brand === null || showroom.brand === brand),
  };
}
export type ShowroomsPageState = ReturnType<typeof useShowroomsPage>;
