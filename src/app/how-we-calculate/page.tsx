import type { Metadata } from "next";

import { HowWeCalculateScreen } from "@/components/fairquote-app";

export const metadata: Metadata = {
  title: "How we calculate",
  description: "How FairQuote separates fixed charges, market prices, and optional dealer extras.",
};

export default function Page() {
  return <HowWeCalculateScreen />;
}
