import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { PurchasesPage } from "@/features/purchase-reports";

export const metadata: Metadata = {
  title: "What I paid",
  description: "The final price of your car, if you want to share it.",
};

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="What I paid" />}>
      <PurchasesPage />
    </Suspense>
  );
}
