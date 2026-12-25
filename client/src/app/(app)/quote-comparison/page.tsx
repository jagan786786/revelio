import type { Metadata } from "next";
import { Suspense } from "react";

import { QuoteComparisonPage } from "@/features/quote-comparison";

export const metadata: Metadata = {
  title: "Compare your quotes",
  description: "Two to four saved quotes side by side.",
};

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <QuoteComparisonPage />
    </Suspense>
  );
}
