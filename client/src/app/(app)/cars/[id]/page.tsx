import type { Metadata } from "next";
import { Suspense } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { CarPage } from "@/features/cars";

export const metadata: Metadata = {
  title: "Car price",
  description:
    "What this car costs on the road near you, who sells it, and what the price is made of.",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Reads the address, which needs a Suspense boundary.
  return (
    <Suspense fallback={<CardSkeleton label="Loading the car…" />}>
      <CarPage variantId={decodeURIComponent(id)} />
    </Suspense>
  );
}
