import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { MarketPage } from "@/features/market";

export const metadata: Metadata = {
  title: "Price trends",
  description: "What showrooms quoted and what buyers paid for a car, month by month.",
};

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Price trends" />}>
      <MarketPage />
    </Suspense>
  );
}
