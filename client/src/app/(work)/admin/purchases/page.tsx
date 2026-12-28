import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AdminPurchasesPage } from "@/features/admin-purchases";

export const metadata: Metadata = { title: "Paid prices", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Paid prices" />}>
      <AdminPurchasesPage />
    </Suspense>
  );
}
