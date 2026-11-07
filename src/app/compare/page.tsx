import type { Metadata } from "next";

import { CompareScreen } from "@/components/fairquote-app";

export const metadata: Metadata = {
  title: "Compare showrooms",
  description: "Compare verified and estimated on-road prices at showrooms near you.",
};

export default function Page() {
  return <CompareScreen />;
}
