import type { Metadata } from "next";
import { Suspense } from "react";

import { ShowroomsPage } from "@/features/showrooms";

export const metadata: Metadata = {
  title: "Showrooms near you",
  description: "Car showrooms of every brand around you, nearest first.",
};

export default function Page() {
  // Reads the address, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <ShowroomsPage />
    </Suspense>
  );
}
