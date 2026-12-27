import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { QuoteRequestsPage } from "@/features/quote-requests";

export const metadata: Metadata = { title: "Private offers" };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Private offers" />}>
      <QuoteRequestsPage />
    </Suspense>
  );
}
