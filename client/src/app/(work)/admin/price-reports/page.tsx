import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AdminPriceReportsPage } from "@/features/admin-price-reports";

export const metadata: Metadata = { title: "Reported prices", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Reported prices" />}>
      <AdminPriceReportsPage />
    </Suspense>
  );
}
