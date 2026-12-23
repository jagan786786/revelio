import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminAreasPage } from "@/features/admin-areas";

export const metadata: Metadata = { title: "Areas", robots: { index: false } };

export default function Page() {
  // The list filter is read from the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <AdminAreasPage />
    </Suspense>
  );
}
