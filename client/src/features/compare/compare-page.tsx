"use client";

import { Suspense } from "react";

import {
  cars,
  defaultFairPriceInput,
  isLiveApi,
  demoLocation,
  samplePincode,
  type ShowroomComparison,
} from "@/services/fairquote";
import { CompareView } from "./components/compare-view";
import { useComparePage, type ComparePageState } from "./hooks/use-compare-page";
import { DEFAULT_RADIUS_KM } from "./hooks/use-compare-filters";
import { summarizeShowrooms } from "./lib/summarize-showrooms";

type ComparePageProps = {
  /**
   * The default demo comparison, rendered on the server so the list is in the first paint;
   * null with the live API (prices depend on the buyer's pincode, so they load in the browser).
   */
  initialData: ShowroomComparison | null;
};

/** Container: wires the hook to the view. */
function ConnectedComparePage({ initialData }: ComparePageProps) {
  return <CompareView state={useComparePage(initialData)} />;
}

/**
 * The compare screen. Reading the URL (filters) is only possible in the browser, so the
 * pre-rendered HTML shows the default board through the same view, and the connected page
 * takes over on load. Both render identically for the default filters.
 */
export function ComparePage({ initialData }: ComparePageProps) {
  return (
    <Suspense fallback={<CompareView state={staticState(initialData)} />}>
      <ConnectedComparePage initialData={initialData} />
    </Suspense>
  );
}

const noop = () => undefined;

/** The default board (or the loading skeleton when there's none yet), for the pre-rendered HTML. */
export function staticState(data: ShowroomComparison | null): ComparePageState {
  return {
    filters: {
      purchase: { ...defaultFairPriceInput, ...(data && { variantId: data.variant.id }) },
      radiusKm: data?.radiusKm || DEFAULT_RADIUS_KM,
      view: "list",
      setPurchase: noop,
      setRadiusKm: noop,
      setView: noop,
      offerId: null,
    },
    variants: isLiveApi() ? [] : cars,
    data,
    live: isLiveApi(),
    origin: { pincode: samplePincode, label: `${samplePincode}, ${demoLocation.label}` },
    loading: data === null,
    summary: summarizeShowrooms(data),
    alerted: null,
    problem: null,
    refreshing: false,
    retry: noop,
    expanded: null,
    toggle: noop,
    selectFromMap: noop,
  };
}
