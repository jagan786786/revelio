"use client";

import { Ban, IndianRupee, Scale, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { fairAmounts, ReportPrice } from "@/features/price-reports";
import { ShortlistButton } from "@/features/wishlist";
import { PriceProblem } from "@/features/purchase";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import { CalculatorForm } from "./calculator-form";
import { ChargeBreakdown } from "./charge-breakdown";
import { FairPriceSummary } from "./fair-price-summary";
import { useCalculatorPage } from "../hooks/use-calculator-page";

export function CalculatorScreen() {
  const { price, updating, problem, retry, handleCalculate } = useCalculatorPage();
  return (
    <>
      {price && (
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
      )}
      <div className="grid gap-6 md:grid-cols-[minmax(280px,340px)_1fr] md:items-start lg:grid-cols-[minmax(300px,380px)_1fr]">
        <div className="min-w-0 md:sticky md:top-24">
          <CalculatorForm onCalculate={handleCalculate} />
        </div>
        <div className="min-w-0 space-y-4">
          {problem && <PriceProblem error={problem} onRetry={retry} />}
          {!price && !problem && updating && <CardSkeleton label="Working out your price…" />}
          {!price && !problem && !updating && (
            <EmptyState
              icon={IndianRupee}
              title="Your fair price appears here"
              description="Choose your car and press “Calculate fair price”."
            />
          )}
          {price && (
            <>
              <FairPriceSummary price={price} updating={updating} />
              <ChargeBreakdown price={price} />
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" className="w-full sm:w-auto">
                  <Link href={purchaseHref(routes.compare, price)}>
                    <Store />
                    Compare showrooms near you
                  </Link>
                </Button>
                <ShortlistButton purchase={price} />
              </div>
              <ReportPrice
                subject={{
                  purchase: price,
                  on: { type: "fair_price" },
                  amounts: fairAmounts(price.lines),
                }}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}
