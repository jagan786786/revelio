"use client";

import { Ban, CircleHelp, IndianRupee, Scale, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { workspaceActions } from "@/providers/workspace-store";
import { calculateFairPrice, getFairPrice, type FairPrice } from "@/services/fairquote";
import { CalculatorForm } from "./components/calculator-form";
import { ChargeBreakdown } from "./components/charge-breakdown";
import { FairPriceSummary } from "./components/fair-price-summary";
import type { CalculatorValues } from "./lib/schema";

export function CalculatorPage() {
  const [price, setPrice] = useState<FairPrice>(() => calculateFairPrice());
  const [updating, setUpdating] = useState(false);

  const handleCalculate = async (values: CalculatorValues) => {
    setUpdating(true);
    try {
      const next = await getFairPrice(values);
      setPrice(next);
      workspaceActions.recordPriceCheck(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn’t calculate this price.");
    } finally {
      setUpdating(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Fair price"
        description="What this car should cost on the road in your area, split into what you must pay, what you can shop around for and what you can refuse."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.howWeCalculate}>
              <CircleHelp />
              How it works
            </Link>
          </Button>
        }
      />
      <StatGrid className="mb-6">
        <StatTile
          icon={IndianRupee}
          label="Fair on-road"
          value={formatLakhRange(price.fairLow, price.fairHigh)}
          hint={price.variant.name}
        />
        <StatTile
          icon={ShieldCheck}
          tone="success"
          label="Must pay"
          value={formatRupees(price.fixedTotal)}
          hint="Same at every showroom"
        />
        <StatTile
          icon={Scale}
          tone="warning"
          label="Insurance from"
          value={formatRupees(price.insuranceLow)}
          hint="Shop around"
        />
        <StatTile
          icon={Ban}
          tone="danger"
          label="Dealer add-ons"
          value="₹0"
          hint="You can refuse them"
        />
      </StatGrid>
      <div className="grid gap-6 md:grid-cols-[minmax(280px,340px)_1fr] md:items-start lg:grid-cols-[minmax(300px,380px)_1fr]">
        <div className="min-w-0 md:sticky md:top-24">
          <CalculatorForm onCalculate={handleCalculate} />
        </div>
        <div className="min-w-0 space-y-4">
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
