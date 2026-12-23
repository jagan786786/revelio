import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminOffersPage } from "@/features/admin-offers";

export const metadata: Metadata = {
  title: "Record showroom quotes",
  robots: { index: false },
};

export default function Page() {
  // The list filter is read from the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <AdminOffersPage />
    </Suspense>
  );
}
