"use client";

import { useQuery } from "@tanstack/react-query";

import {
  isLiveApi,
  lowestPriced,
  showroomComparisonQuery,
  type FairPriceInput,
  type Showroom,
} from "@/services/fairquote";

const RADIUS_KM = 20;

export type NearbyShowrooms = {
  status: "off" | "loading" | "failed" | "ready";
  showrooms: Showroom[];
  /** The complete quote that asks for the least money; null when there is none (yet). */
  lowest: Showroom | null;
  /** What to say next to the price: the showroom, or why there is no price. */
  note: string;
  retry: () => void;
};

/**
 * Showrooms near the buyer, for the pages that show only the first few. It is the same query the
 * Showrooms page runs, so they agree. `null` = there is no purchase to ask about.
 */
export function useNearbyShowrooms(purchase: FairPriceInput | null): NearbyShowrooms {
  const query = useQuery({
    ...showroomComparisonQuery({ ...(purchase ?? NOTHING), radiusKm: RADIUS_KM }),
    enabled: purchase !== null,
  });
  const retry = () => void query.refetch();
  if (!purchase) {
    return { status: "off", showrooms: [], lowest: null, note: "Audit a quote to see", retry };
  }
  if (query.data) {
    const { showrooms } = query.data;
    const lowest = lowestPriced(showrooms);
    // Showrooms quote for a first car; anyone else pays more road tax than their prices show.
    const quotedForFirstCar = isLiveApi() && purchase.ownerType !== "individual";
    const note =
      (lowest && `${lowest.name}${quotedForFirstCar ? " (first-car quote)" : ""}`) ??
      (showrooms.length > 0 ? "No complete quote yet" : `No quotes within ${RADIUS_KM} km`);
    return { status: "ready", showrooms, lowest, note, retry };
  }
  // A retry shows as loading, not as the old failure.
  return query.isError && !query.isFetching
    ? { status: "failed", showrooms: [], lowest: null, note: "Prices didn’t load", retry }
    : { status: "loading", showrooms: [], lowest: null, note: "Checking showrooms…", retry };
}

const NOTHING: FairPriceInput = {
  variantId: "",
  pincode: "",
  ownerType: "individual",
  payment: "cash",
};
