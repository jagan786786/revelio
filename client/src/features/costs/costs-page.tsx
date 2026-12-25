"use client";

import { Fuel, Landmark, PiggyBank } from "lucide-react";

import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { NumberField } from "@/components/shared/number-field";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { LoanResult, OwnershipResult } from "./components/cost-results";
import { useCosts } from "./hooks/use-costs";
import { cn } from "@/lib/utils";
import { FUEL_KINDS, FUELS } from "./lib/fuels";

export function CostsPage() {
  const costs = useCosts();
  const { live, car, inputs, problems, change, changeFuel, loan, cost, error, updating } = costs;
  const field = (name: "price" | "downPayment" | "insurancePerYear" | "servicingPerYear") => ({
    value: inputs[name],
    onChange: (value: number) => change({ [name]: value }),
    unit: "₹",
    problem: problems[name] ?? null,
  });
  const { unit } = FUELS[inputs.fuel];
  return (
    <>
      <PageHeader
        title="Loan and running cost"
        description="What the car costs each month, and over five years. The figures are examples to start from: put in your bank’s, your car’s and today’s."
      />
      {!live ? (
        <NeedsLiveApi what="Working out costs" />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
          <div className="space-y-4">
            <SectionCard
              id="loan"
              icon={Landmark}
              title="The loan"
              description={car ? `Starts with the fair price of the ${car}` : undefined}
              bodyClassName="grid gap-4 sm:grid-cols-2"
            >
              <NumberField label="On-road price" {...field("price")} />
              <NumberField label="Down payment" {...field("downPayment")} />
              <NumberField
                label="Interest a year"
                unit="%"
                value={inputs.annualRatePercent}
                onChange={(annualRatePercent) => change({ annualRatePercent })}
                problem={problems.annualRatePercent}
              />
              <NumberField
                label="Loan for"
                unit="years"
                value={inputs.years}
                onChange={(years) => change({ years })}
                problem={problems.years}
              />
            </SectionCard>
            <SectionCard
              id="running"
              icon={Fuel}
              title="Using it"
              bodyClassName="grid gap-4 sm:grid-cols-2"
            >
              <SegmentedControl
                className="sm:col-span-2"
                label="Runs on"
                value={inputs.fuel}
                onValueChange={changeFuel}
                options={FUEL_KINDS.map((value) => ({ value, label: FUELS[value].label }))}
              />
              <NumberField
                label="You drive"
                unit="km a year"
                value={inputs.kmPerYear}
                onChange={(kmPerYear) => change({ kmPerYear })}
                problem={problems.kmPerYear}
              />
              <NumberField
                label="It goes"
                unit={`km / ${unit}`}
                value={inputs.kmPerUnit}
                onChange={(kmPerUnit) => change({ kmPerUnit })}
                problem={problems.kmPerUnit}
              />
              <NumberField
                label={`Price of a ${unit}`}
                unit="₹"
                value={inputs.pricePerUnit}
                onChange={(pricePerUnit) => change({ pricePerUnit })}
                problem={problems.pricePerUnit}
              />
              <NumberField label="Servicing a year" {...field("servicingPerYear")} />
              <NumberField
                label="Insurance renewal a year"
                hint="From the second year on"
                {...field("insurancePerYear")}
              />
              <NumberField
                label="Worth after five years"
                unit="%"
                hint="Of the on-road price"
                value={inputs.resalePercent}
                onChange={(resalePercent) => change({ resalePercent })}
                problem={problems.resalePercent}
              />
            </SectionCard>
          </div>
          <aside
            aria-live="polite"
            aria-busy={updating}
            className={cn("space-y-4 lg:sticky lg:top-24", updating && "opacity-60")}
          >
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error.message}
              </p>
            )}
            {loan && <LoanResult loan={loan} />}
            {cost && <OwnershipResult cost={cost} stillOwed={loan?.within.balance ?? 0} />}
            {!loan && !error && (
              <SectionCard id="costs-waiting" icon={PiggyBank} title="Your costs">
                <p className="text-sm text-muted-foreground">
                  They appear here once every figure on the left can be used.
                </p>
              </SectionCard>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
