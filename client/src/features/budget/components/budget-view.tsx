"use client";

import { CarFront, Wallet } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NumberField } from "@/components/shared/number-field";
import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { PincodeField, PriceProblem } from "@/features/purchase";
import { formatDay } from "@/lib/dates";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import type { BudgetMatch, Purchase } from "@/services/fairquote";
import type { useBudgetPage } from "../hooks/use-budget-page";

const LAKH = 100_000;
/** Budgets to start from. */
const USUAL = [8, 10, 15, 20, 30];

export type BudgetViewProps = ReturnType<typeof useBudgetPage>;

/** The budget screen, from plain props. */
export function BudgetView({
  budget,
  purchase,
  onBudget,
  onPurchase,
  usable,
  found,
  error,
  onRetry,
  updating,
}: BudgetViewProps) {
  const { pincode, ownerType, payment } = purchase;
  return (
    <>
      <PageHeader
        title="Cars in my budget"
        description="On-road prices with tax, registration and insurance, not the price in the advertisement."
      />
      <>
        <div className="mb-6 grid gap-4 rounded-xl border bg-card p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <BudgetForm key={budget} budget={budget} onBudget={onBudget} />
            <PincodeField
              key={pincode}
              pincode={pincode}
              onChange={(next) => onPurchase({ pincode: next })}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
            <OwnerTypeField
              value={ownerType}
              onChange={(next) => onPurchase({ ownerType: next })}
            />
            <SegmentedControl
              label="Payment"
              value={payment}
              onValueChange={(next) => onPurchase({ payment: next })}
              options={[
                { value: "cash", label: "Cash" },
                { value: "loan", label: "Loan" },
              ]}
            />
          </div>
        </div>
        {!usable && (
          <EmptyState
            icon={Wallet}
            title="What can you spend?"
            description="Enter the most you want to pay in total, up to ₹10 crore, or start with one of these."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {USUAL.map((lakh) => (
                  <Button
                    key={lakh}
                    variant="outline"
                    className="h-11 px-4 font-bold"
                    onClick={() => onBudget(lakh * LAKH)}
                  >
                    ₹{lakh} lakh
                  </Button>
                ))}
              </div>
            }
          />
        )}
        {usable && !found && !error && <CardSkeleton label="Looking for cars…" rows={4} />}
        {error && <PriceProblem error={error} onRetry={onRetry} />}
        {found && budget !== null && (
          <div aria-busy={updating} className={updating ? "opacity-60" : ""}>
            <Matches
              matches={found.matches}
              asOf={found.asOf}
              budget={budget}
              purchase={purchase}
            />
          </div>
        )}
      </>
    </>
  );
}

function BudgetForm({
  budget,
  onBudget,
}: {
  budget: number | null;
  onBudget: (budget: number) => void;
}) {
  const [draft, setDraft] = useState(budget ?? 0);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onBudget(Math.round(draft));
  };
  return (
    <form onSubmit={submit} className="flex flex-1 items-end gap-2">
      <div className="flex-1">
        <NumberField
          label="On-road budget"
          unit="₹"
          value={draft}
          onChange={setDraft}
          placeholder="1500000"
        />
      </div>
      <Button type="submit" className="h-10">
        Show cars
      </Button>
    </form>
  );
}

function Matches({
  matches,
  asOf,
  budget,
  purchase,
}: {
  matches: BudgetMatch[];
  asOf: string;
  budget: number;
  purchase: Purchase;
}) {
  if (matches.length === 0) {
    return (
      <EmptyState
        icon={CarFront}
        title="No car fits yet"
        description={`We have no car whose on-road price at ${purchase.pincode} starts under ${formatRupees(budget)}.`}
      />
    );
  }
  return (
    <SectionCard
      id="budget-matches"
      icon={CarFront}
      title={`${String(matches.length)} ${matches.length === 1 ? "car" : "cars"}`}
      description={`Fair on-road prices at ${purchase.pincode} on ${formatDay(asOf)}, lowest first`}
      bodyClassName="p-0 sm:p-0"
    >
      <ul className="divide-y">
        {matches.map(({ variant, fairLow, fairHigh, partial, priceFrom }) => (
          <li
            key={variant.id}
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
          >
            <div className="min-w-0">
              <h3 className="font-bold">
                <Link
                  href={purchaseHref(routes.compare, { ...purchase, variantId: variant.id })}
                  className="hover:underline"
                >
                  {variant.name}
                </Link>
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Ex-showroom price since {formatDay(priceFrom)}
              </p>
            </div>
            <div className="text-right">
              <p className="font-extrabold tabular-nums">{formatLakhRange(fairLow, fairHigh)}</p>
              {partial ? (
                <Badge variant="warning">Fits with the cheapest insurance only</Badge>
              ) : (
                <Badge variant="success">Fits</Badge>
              )}
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
