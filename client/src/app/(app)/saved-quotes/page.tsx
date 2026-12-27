import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { SavedQuotesPage } from "@/features/saved-quotes";

export const metadata: Metadata = {
  title: "Saved quotes",
  description: "Your dealers’ quotes, on every device.",
};

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Saved quotes" />}>
      <SavedQuotesPage />
    </Suspense>
  );
}
