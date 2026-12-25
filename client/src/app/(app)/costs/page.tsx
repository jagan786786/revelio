import type { Metadata } from "next";
import { Suspense } from "react";

import { CostsPage } from "@/features/costs";

export const metadata: Metadata = {
  title: "Loan and running cost",
  description: "Monthly instalment and five-year cost of a car.",
};

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <CostsPage />
    </Suspense>
  );
}
