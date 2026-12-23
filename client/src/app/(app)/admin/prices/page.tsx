import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPricesPage } from "@/features/admin-prices";

export const metadata: Metadata = {
  title: "Publish prices",
  robots: { index: false },
};

export default function Page() {
  // The list filter is read from the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <AdminPricesPage />
    </Suspense>
  );
}
