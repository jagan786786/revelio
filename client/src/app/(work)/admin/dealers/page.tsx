import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AdminDealersPage } from "@/features/admin-dealers";

export const metadata: Metadata = { title: "Dealers", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Dealers" />}>
      <AdminDealersPage />
    </Suspense>
  );
}
