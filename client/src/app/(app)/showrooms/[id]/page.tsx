import type { Metadata } from "next";
import { Suspense } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { ShowroomPage } from "@/features/showrooms";

export const metadata: Metadata = {
  title: "Showroom",
  description: "What this showroom charges for each car, next to the fair price.",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Reads the address, which needs a Suspense boundary.
  return (
    <Suspense fallback={<CardSkeleton label="Loading the showroom…" />}>
      <ShowroomPage showroomId={decodeURIComponent(id)} />
    </Suspense>
  );
}
