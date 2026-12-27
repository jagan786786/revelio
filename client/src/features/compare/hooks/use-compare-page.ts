"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { canBePriced, usePurchase } from "@/features/purchase";
import { scrollBehavior } from "@/lib/motion";
import { workspaceActions } from "@/providers/workspace-store";
import { showroomComparisonQuery, variantsQuery } from "@/services/fairquote";
import { summarizeShowrooms } from "../lib/summarize-showrooms";
import { useAlertedOffer } from "./use-alerted-offer";
import { useCompareFilters } from "./use-compare-filters";

/**
 * Everything the compare screen knows and does (the "container" half). The view gets the
 * result as props and only renders.
 */
export function useComparePage() {
  const current = usePurchase();
  const filters = useCompareFilters(current);
  const { data: variants } = useQuery(variantsQuery());
  const { purchase } = filters;
  const [expanded, setExpanded] = useState<string | null>(null);

  // Opening the comparison counts as the "compare showrooms" step on the dashboard.
  useEffect(() => workspaceActions.markCompared(), []);

  const params = { ...purchase, radiusKm: filters.radiusKm };
  const query = useQuery({
    ...showroomComparisonQuery(params),
    enabled: canBePriced(purchase),
    // Later choices keep the last board on screen, dimmed, until the next one arrives.
    placeholderData: keepPreviousData,
  });
  const data = query.data ?? null;
  const alerted = useAlertedOffer(filters.offerId, query.isPlaceholderData ? null : data);

  return {
    filters,
    /** The cars to choose from. */
    variants: variants ?? [],
    data,
    /** True while the first board is loading (nothing to show yet). */
    loading: query.isPending,
    summary: summarizeShowrooms(data),
    alerted,
    /** Why the board didn't load, if it didn't. */
    problem: query.isError ? query.error : null,
    refreshing: query.isPlaceholderData,
    retry: () => void query.refetch(),
    expanded,
    /** From a pin on the map to that showroom's details in the list. */
    openInList: (id: string) => {
      filters.setView("list");
      setExpanded(id);
      // Once the list is back on screen.
      window.setTimeout(() => {
        document
          .getElementById(`showroom-${id}`)
          ?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
      }, 100);
    },
    toggle: (id: string) => setExpanded((current) => (current === id ? null : id)),
  };
}

export type ComparePageState = ReturnType<typeof useComparePage>;
