"use client";

import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { startTransition } from "react";

import type { ViewMode } from "../components/compare-filters";

export const DEFAULT_RADIUS_KM = 20;

/**
 * URL state: the car, radius and view live in the address (?car=…&radius=…&view=map), so a
 * refresh or a shared link shows the same board. Defaults are left out of the URL.
 */
export function useCompareFilters(defaultVariantId: string) {
  const [filters, setFilters] = useQueryStates(
    {
      car: parseAsString.withDefault(defaultVariantId),
      radius: parseAsInteger.withDefault(DEFAULT_RADIUS_KM),
      view: parseAsStringLiteral(["list", "map"] as const).withDefault("list"),
    },
    { history: "replace", scroll: false, startTransition },
  );
  return {
    variantId: filters.car,
    radiusKm: filters.radius,
    view: filters.view as ViewMode,
    setVariantId: (car: string) => void setFilters({ car }),
    setRadiusKm: (radius: number) => void setFilters({ radius }),
    setView: (view: ViewMode) => void setFilters({ view }),
  };
}
