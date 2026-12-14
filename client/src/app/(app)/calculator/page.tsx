import type { Metadata } from "next";

import { CalculatorPage } from "@/features/calculator/calculator-page";

export const metadata: Metadata = {
  title: "Fair price calculator",
  description:
    "Separate fixed charges, market-rate insurance, and optional extras for your car and pincode.",
};

export default function Page() {
  return <CalculatorPage />;
}
