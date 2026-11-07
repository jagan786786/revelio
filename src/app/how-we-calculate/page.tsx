import type { Metadata } from "next";

import { HowWeCalculatePage } from "@/features/how-we-calculate/how-we-calculate-page";

export const metadata: Metadata = {
  title: "How we calculate",
  description: "How FairQuote separates fixed charges, market prices, and optional dealer extras.",
};

export default function Page() {
  return <HowWeCalculatePage />;
}
