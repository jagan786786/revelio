import type { Metadata } from "next";

import { ComparePage } from "@/features/compare/compare-page";

export const metadata: Metadata = {
  title: "Compare showrooms",
  description: "Compare verified and estimated on-road prices at showrooms near you.",
};

export default function Page() {
  return <ComparePage />;
}
