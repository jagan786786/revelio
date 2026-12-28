"use client";

import { CompareCarsView } from "./components/compare-cars-view";
import { useCompareCars } from "./hooks/use-compare-cars";

export function CompareCarsPage() {
  return <CompareCarsView state={useCompareCars()} />;
}
