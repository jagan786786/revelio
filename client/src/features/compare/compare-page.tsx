"use client";

import { Suspense } from "react";

import { BoardSkeleton } from "./components/board-skeleton";
import { CompareView } from "./components/compare-view";
import { useComparePage } from "./hooks/use-compare-page";

/** Container: wires the hook to the view. */
function ConnectedComparePage() {
  return <CompareView state={useComparePage()} />;
}

/** The compare screen. What it is about is in the address, which only the browser can read. */
export function ComparePage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <ConnectedComparePage />
    </Suspense>
  );
}
