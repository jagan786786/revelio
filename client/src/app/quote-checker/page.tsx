import type { Metadata } from "next";

import { QuoteCheckerPage } from "@/features/quote-checker/quote-checker-page";

export const metadata: Metadata = {
  title: "Check your quote",
  description: "Upload a dealer proforma and see every line next to a fair Hyderabad estimate.",
};

export default function Page() {
  return <QuoteCheckerPage />;
}
