"use client";

import { CircleHelp, Store } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { calculateFairPrice, getFairPrice, type FairPrice } from "@/services/fairquote";
import { CalculatorForm } from "./components/calculator-form";
import { ChargeBreakdown } from "./components/charge-breakdown";
import { FairPriceSummary } from "./components/fair-price-summary";
import type { CalculatorValues } from "./schema";

export function CalculatorPage() {
  const [price, setPrice] = useState<FairPrice>(() => calculateFairPrice());
  const [updating, setUpdating] = useState(false);

  const handleCalculate = async (values: CalculatorValues) => {
    setUpdating(true);
    try {
      setPrice(await getFairPrice(values));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn’t calculate this price.");
    } finally {
      setUpdating(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Fair price calculator"
        title="Know the number before you negotiate."
        description="Choose your car and location. We separate fixed charges from market prices and optional extras."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.howWeCalculate}>
              <CircleHelp />
              How it works
            </Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(300px,380px)_1fr] lg:items-start">
        <div className="lg:sticky lg:top-24">
          <CalculatorForm onCalculate={handleCalculate} />
        </div>
        <div className="space-y-6">
          <FairPriceSummary price={price} updating={updating} />
          <ChargeBreakdown price={price} />
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link href={routes.compare}>
              <Store />
              Compare showrooms near you
            </Link>
          </Button>
        </div>
      </div>
    </>
  );
}
