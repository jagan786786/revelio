"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { nearbyShowroomsQuery } from "@/services/fairquote";

export type BrandShowrooms = { count: number; nearestKm: number | null };
const NONE: BrandShowrooms = { count: 0, nearestKm: null };

/** How many showrooms of a brand we list near the buyer, and how far the nearest one is. */
export function useBrandShowrooms(pincode: string) {
  const { data } = useQuery(nearbyShowroomsQuery(pincode));
  return useMemo(() => {
    const brands = new Map<string, BrandShowrooms>();
    // Nearest first, so the first of a brand is its nearest.
    for (const { showroom, distanceKm } of data ?? []) {
      const known = brands.get(showroom.brand);
      brands.set(showroom.brand, {
        count: (known?.count ?? 0) + 1,
        nearestKm: known?.nearestKm ?? distanceKm,
      });
    }
    /** Undefined until we know. */
    return (brand: string) => (data ? (brands.get(brand) ?? NONE) : undefined);
  }, [data]);
}

export function sayShowrooms(near: BrandShowrooms | undefined): string {
  if (!near) return "\u00a0";
  if (near.count === 0) return "No showroom listed near you yet";
  return `${String(near.count)} ${near.count === 1 ? "showroom" : "showrooms"} near you`;
}
