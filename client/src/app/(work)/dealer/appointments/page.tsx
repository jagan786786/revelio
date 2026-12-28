import type { Metadata } from "next";
import { Suspense } from "react";

import { AppointmentsPage } from "@/features/dealer-portal";

export const metadata: Metadata = { title: "Branch test drives", robots: { index: false } };

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <AppointmentsPage />
    </Suspense>
  );
}
