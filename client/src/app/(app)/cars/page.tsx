import type { Metadata } from "next";
import { Suspense } from "react";

import { CarsPage } from "@/features/cars";

export const metadata: Metadata = {
  title: "New cars and their on-road prices",
  description: "Every car we have checked, with road tax, registration and insurance in the price.",
};

export default function Page() {
  // Reads the address, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <CarsPage />
    </Suspense>
  );
}
