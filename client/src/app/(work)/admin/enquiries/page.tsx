import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AdminEnquiriesPage } from "@/features/admin-enquiries";

export const metadata: Metadata = { title: "Enquiry inbox", robots: { index: false } };

export default function Page() {
  // The page reads its section from the URL (?status=…), which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Enquiry inbox" />}>
      <AdminEnquiriesPage />
    </Suspense>
  );
}
