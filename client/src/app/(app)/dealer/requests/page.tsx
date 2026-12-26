import type { Metadata } from "next";
import { Suspense } from "react";

import { BranchRequestsPage } from "@/features/dealer-portal";

export const metadata: Metadata = { title: "Price requests", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <BranchRequestsPage />
    </Suspense>
  );
}
