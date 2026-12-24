"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { usePurchase } from "@/features/purchase";
import { scrollBehavior } from "@/lib/motion";
import { workspaceActions } from "@/providers/workspace-store";
import {
  cars,
  defaultFairPriceInput,
  demoLocation,
  isLiveApi,
  samplePincode,
  showroomComparisonQuery,
  variantsQuery,
  type ShowroomComparison,
} from "@/services/fairquote";
import { summarizeShowrooms } from "../lib/summarize-showrooms";
import { useAlertedOffer } from "./use-alerted-offer";
import { useCompareFilters } from "./use-compare-filters";

/**
 * Everything the compare screen knows and does (the "container" half). The view gets the
 * result as props and only renders. `initialData` is the pre-rendered demo board, or null
 * with the live API (the board then loads in the browser for the buyer's pincode).
 */
export function useComparePage(initialData: ShowroomComparison | null) {
  const live = isLiveApi();
  const current = usePurchase();
  const filters = useCompareFilters(current);
  const { data: liveVariants } = useQuery({ ...variantsQuery(), enabled: live });
  // The demo showrooms are all in one place, whatever the buyer's pincode.
  const purchase = live ? filters.purchase : { ...filters.purchase, pincode: samplePincode };
  const { pincode } = purchase;
  const origin = { pincode, label: live ? pincode : `${pincode}, ${demoLocation.label}` };
  const [expanded, setExpanded] = useState<string | null>(null);

  // Opening the comparison counts as the "compare showrooms" step on the dashboard.
  useEffect(() => workspaceActions.markCompared(), []);

  const params = { ...purchase, radiusKm: filters.radiusKm };
  const isInitial =
    initialData !== null &&
    params.variantId === initialData.variant.id &&
    params.radiusKm === initialData.radiusKm &&
    params.ownerType === defaultFairPriceInput.ownerType &&
    params.payment === defaultFairPriceInput.payment;
  const query = useQuery({
    ...showroomComparisonQuery(params),
    // The server-fetched board is the first paint; later choices keep the last board on
    // screen, dimmed, until the next one arrives.
    initialData: isInitial ? (initialData ?? undefined) : undefined,
    placeholderData: keepPreviousData,
  });
  const data = query.data ?? initialData;
  const alerted = useAlertedOffer(filters.offerId, query.isPlaceholderData ? null : data);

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
    filters: { ...filters, purchase },
    /** The cars to choose from: the API's catalogue when live. */
    variants: live ? (liveVariants ?? []) : cars,
    data,
    live,
    origin,
    /** True while the first live board is loading (nothing to show yet). */
    loading: data === null && query.isPending,
    summary: summarizeShowrooms(data),
    alerted,
    /** Why the board didn't load, if it didn't. */
    problem: query.isError ? query.error : null,
    refreshing: query.isPlaceholderData,
    retry: () => void query.refetch(),
    expanded,
    toggle: (id: string) => setExpanded((current) => (current === id ? null : id)),
    selectFromMap,
  };
}

export type ComparePageState = ReturnType<typeof useComparePage>;
