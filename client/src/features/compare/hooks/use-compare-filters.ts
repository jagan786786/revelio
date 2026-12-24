"use client";

import { parseAsInteger, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { usePurchaseParams } from "@/features/purchase";
import type { FairPriceInput } from "@/services/fairquote";

export const DEFAULT_RADIUS_KM = 20;

/**
 * URL state: the purchase (?car=…&pincode=…&buyer=…&payment=…) and radius live in the
 * address, so a refresh or a shared link shows the same board. What it leaves out comes from
 * `fallback`, the purchase the buyer is working on.
 */
export function useCompareFilters(fallback: FairPriceInput) {
  const { fromAddress, setPurchase } = usePurchaseParams();
  const [filters, setFilters] = useQueryStates(
    {
      radius: parseAsInteger.withDefault(DEFAULT_RADIUS_KM),
      /** The quote an alert was about. */
      offer: parseAsInteger,
    },
    { history: "replace", scroll: false, startTransition },
  );
  return {
    purchase: { ...fallback, ...fromAddress },
    radiusKm: filters.radius,
    offerId: filters.offer,
    // Once they look at something else, the alert's quote is no longer what the page is about.
    setPurchase: (change: Partial<FairPriceInput>) => {
      setPurchase(change);
      void setFilters({ offer: null });
    },
    setRadiusKm: (radius: number) => void setFilters({ radius }),
  };
}
