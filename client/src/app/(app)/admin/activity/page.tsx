import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AdminActivityPage } from "@/features/admin-activity";

export const metadata: Metadata = { title: "Activity", robots: { index: false } };

export default function Page() {
  // The list filter is read from the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Activity" />}>
      <AdminActivityPage />
    </Suspense>
  );
}
