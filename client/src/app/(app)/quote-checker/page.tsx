import type { Metadata } from "next";

import { QuoteCheckerPage } from "@/features/quote-checker/quote-checker-page";

export const metadata: Metadata = {
  title: "Check your quote",
  description: "Enter a dealer quote and see every line next to a fair Hyderabad estimate.",
};

export default function Page() {
  return <QuoteCheckerPage />;
}
