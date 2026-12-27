import type { Metadata } from "next";

import { QuoteCheckerPage } from "@/features/quote-checker";

export const metadata: Metadata = {
  title: "Check your quote",
  description: "Enter a dealer quote and see every line next to its fair amount.",
};

export default function Page() {
  return <QuoteCheckerPage />;
}
