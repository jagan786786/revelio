import type { Metadata } from "next";

import { PriceReportsPage } from "@/features/price-reports";

export const metadata: Metadata = {
  title: "Reported prices",
  description: "Amounts you told us are wrong, and what we found.",
};

export default function Page() {
  return <PriceReportsPage />;
}
