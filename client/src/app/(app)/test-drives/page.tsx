import type { Metadata } from "next";
import { Suspense } from "react";

import { TestDrivesPage } from "@/features/test-drives";

export const metadata: Metadata = { title: "Test drives" };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <TestDrivesPage />
    </Suspense>
  );
}
