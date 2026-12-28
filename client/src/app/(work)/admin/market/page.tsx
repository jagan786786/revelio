import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AdminMarketPage } from "@/features/admin-market";

export const metadata: Metadata = { title: "Unusual prices", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Unusual prices" />}>
      <AdminMarketPage />
    </Suspense>
  );
}
