import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { BudgetPage } from "@/features/budget";

export const metadata: Metadata = {
  title: "Cars in my budget",
  description: "Cars whose on-road price fits what you want to spend.",
};

export default function Page() {
  // Reads the URL, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<PageSkeleton title="Cars in my budget" />}>
      <BudgetPage />
    </Suspense>
  );
}
