"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { scrollBehavior } from "@/lib/motion";
import { workspaceActions } from "@/providers/workspace-store";
import { showroomComparisonQuery, type ShowroomComparison } from "@/services/fairquote";
import { summarizeShowrooms } from "../lib/summarize-showrooms";
import { useCompareFilters } from "./use-compare-filters";

/**
 * Everything the compare screen knows and does (the "container" half). The view gets the
 * result as props and only renders.
 */
export function useComparePage(initialData: ShowroomComparison) {
  const filters = useCompareFilters(initialData.variant.id);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Opening the comparison counts as the "compare showrooms" step on the dashboard.
  useEffect(() => workspaceActions.markCompared(), []);

  const params = { variantId: filters.variantId, radiusKm: filters.radiusKm };
  const isInitial =
    params.variantId === initialData.variant.id && params.radiusKm === initialData.radiusKm;
  const query = useQuery({
    ...showroomComparisonQuery(params),
    // The server-fetched board is the first paint; later choices keep the last board on
    // screen, dimmed, until the next one arrives.
    initialData: isInitial ? initialData : undefined,
    placeholderData: keepPreviousData,
  });
  const data = query.data ?? initialData;

  const selectFromMap = (showroomId: string) => {
    filters.setView("list");
    setExpanded(showroomId);
    requestAnimationFrame(() =>
      document
        .getElementById(`showroom-${showroomId}`)
        ?.scrollIntoView({ behavior: scrollBehavior(), block: "center" }),
    );
  };

  return {
    filters,
    data,
    summary: summarizeShowrooms(data.showrooms),
    failed: query.isError,
    refreshing: query.isPlaceholderData,
    retry: () => void query.refetch(),
    expanded,
    toggle: (id: string) => setExpanded((current) => (current === id ? null : id)),
    selectFromMap,
  };
}

export type ComparePageState = ReturnType<typeof useComparePage>;
