import type { Metadata } from "next";
import { Suspense } from "react";

import { CompareCarsPage } from "@/features/cars";

export const metadata: Metadata = {
  title: "Compare cars",
  description:
    "Up to three cars of any brand side by side: price, loan, size, mileage and the nearest showroom.",
};

export default function Page() {
  // Reads the address, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <CompareCarsPage />
    </Suspense>
  );
}
