"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useAccount } from "@/features/account";
import { scrollBehavior } from "@/lib/motion";
import { workspaceActions } from "@/providers/workspace-store";
import {
  defaultVariantId,
  demoLocation,
  isLiveApi,
  samplePincode,
  showroomComparisonQuery,
  type ShowroomComparison,
} from "@/services/fairquote";
import { summarizeShowrooms } from "../lib/summarize-showrooms";
import { useCompareFilters } from "./use-compare-filters";

/** Where prices are compared from: the buyer's pincode (live API) or the demo location. */
function useOrigin(live: boolean) {
  const { account } = useAccount();
  if (!live) return { pincode: samplePincode, label: `${samplePincode}, ${demoLocation.label}` };
  const pincode = account?.preferences.buying.pincode ?? samplePincode;
  return { pincode, label: pincode };
}

/**
 * Everything the compare screen knows and does (the "container" half). The view gets the
 * result as props and only renders. `initialData` is the pre-rendered demo board, or null
 * with the live API (the board then loads in the browser for the buyer's pincode).
 */
export function useComparePage(initialData: ShowroomComparison | null) {
  const live = isLiveApi();
  const origin = useOrigin(live);
  const filters = useCompareFilters(initialData?.variant.id ?? defaultVariantId);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Opening the comparison counts as the "compare showrooms" step on the dashboard.
  useEffect(() => workspaceActions.markCompared(), []);

  const params = live
    ? { variantId: filters.variantId, radiusKm: filters.radiusKm, pincode: origin.pincode }
    : { variantId: filters.variantId, radiusKm: filters.radiusKm };
  const isInitial =
    initialData !== null &&
    params.variantId === initialData.variant.id &&
    params.radiusKm === initialData.radiusKm;
  const query = useQuery({
    ...showroomComparisonQuery(params),
    // The server-fetched board is the first paint; later choices keep the last board on
    // screen, dimmed, until the next one arrives.
    initialData: isInitial ? (initialData ?? undefined) : undefined,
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
    live,
    origin,
    /** True while the first live board is loading (nothing to show yet). */
    loading: data === null && query.isPending,
    summary: summarizeShowrooms(data?.showrooms ?? []),
    failed: query.isError,
    refreshing: query.isPlaceholderData,
    retry: () => void query.refetch(),
    expanded,
    toggle: (id: string) => setExpanded((current) => (current === id ? null : id)),
    selectFromMap,
  };
}

export type ComparePageState = ReturnType<typeof useComparePage>;
