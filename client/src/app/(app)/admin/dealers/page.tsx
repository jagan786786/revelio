import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminDealersPage } from "@/features/admin-dealers";

export const metadata: Metadata = { title: "Dealers", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <AdminDealersPage />
    </Suspense>
  );
}
