import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { TestDrivesPage } from "@/features/test-drives";

export const metadata: Metadata = { title: "Test drives" };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Test drives" />}>
      <TestDrivesPage />
    </Suspense>
  );
}
