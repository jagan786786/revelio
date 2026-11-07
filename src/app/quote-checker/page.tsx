import type { Metadata } from "next";

import { QuoteCheckerScreen } from "@/components/fairquote-app";

export const metadata: Metadata = {
  title: "Check your quote",
  description: "Upload a dealer proforma and see every line next to a fair Hyderabad estimate.",
};

export default function Page() {
  return <QuoteCheckerScreen />;
}
