import type { Metadata } from "next";

import { ComparePage } from "@/features/compare";
import { getShowroomComparison, isLiveApi } from "@/services/fairquote";

export const metadata: Metadata = {
  title: "Compare showrooms",
  description: "Compare verified and estimated on-road prices at showrooms near you.",
};

export default async function Page() {
  // Demo: rendered at build time, so the default board ships in the HTML. Live: prices
  // depend on the buyer's own pincode, so the browser fetches them (with a skeleton).
  const initialData = isLiveApi() ? null : await getShowroomComparison();
  return <ComparePage initialData={initialData} />;
}
