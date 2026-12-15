"use client";

import { Suspense } from "react";

import type { ShowroomComparison } from "@/services/fairquote";
import { CompareView } from "./components/compare-view";
import { useComparePage, type ComparePageState } from "./hooks/use-compare-page";
import { DEFAULT_RADIUS_KM } from "./hooks/use-compare-filters";
import { summarizeShowrooms } from "./lib/summarize-showrooms";

type ComparePageProps = {
  /** The default comparison, fetched on the server so the list is in the first paint. */
  initialData: ShowroomComparison;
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

/** The default board, for the pre-rendered HTML. */
export function staticState(data: ShowroomComparison): ComparePageState {
  return {
    filters: {
      variantId: data.variant.id,
      radiusKm: data.radiusKm || DEFAULT_RADIUS_KM,
      view: "list",
      setVariantId: noop,
      setRadiusKm: noop,
      setView: noop,
    },
    data,
    summary: summarizeShowrooms(data.showrooms),
    failed: false,
    refreshing: false,
    retry: noop,
    expanded: null,
    toggle: noop,
    selectFromMap: noop,
  };
}
