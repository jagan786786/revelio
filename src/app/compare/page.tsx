import type { Metadata } from "next";

import { ComparePage } from "@/features/compare/compare-page";
import { getShowroomComparison } from "@/services/fairquote";

export const metadata: Metadata = {
  title: "Compare showrooms",
  description: "Compare verified and estimated on-road prices at showrooms near you.",
};

export default async function Page() {
  // Rendered at build time, so the default comparison ships in the HTML.
  const initialData = await getShowroomComparison();
  return <ComparePage initialData={initialData} />;
}
