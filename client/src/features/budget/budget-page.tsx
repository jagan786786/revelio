"use client";

import { useQuery } from "@tanstack/react-query";
import { CarFront, Wallet } from "lucide-react";
import Link from "next/link";
import { parseAsInteger, useQueryState } from "nuqs";
import { useState, type FormEvent } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { NumberField } from "@/components/shared/number-field";
import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { PincodeField, PriceProblem, usePurchase, usePurchaseParams } from "@/features/purchase";
import { formatDay } from "@/lib/dates";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import { budgetQuery, isLiveApi, type BudgetMatch, type Purchase } from "@/services/fairquote";

const MOST = 10_00_00_000;

/** Which cars an on-road budget buys here. Budget and purchase are in the address. */
export function BudgetPage() {
  const live = isLiveApi();
  const current = usePurchase();
  const { fromAddress, setPurchase } = usePurchaseParams();
  const { pincode, ownerType, payment } = { ...current, ...fromAddress };
  const purchase: Purchase = { pincode, ownerType, payment };
  const [budget, setBudget] = useQueryState("budget", parseAsInteger);
  const usable = budget !== null && budget > 0 && budget <= MOST;
  const { data, error, isPending, refetch, isPlaceholderData } = useQuery({
    ...budgetQuery(budget ?? 0, purchase),
    enabled: live && usable,
  });
  return (
    <>
      <PageHeader
        title="Cars in my budget"
        description="On-road prices with tax, registration and insurance, not the price in the advertisement."
      />
      {!live ? (
        <NeedsLiveApi what="Finding cars by budget" />
      ) : (
        <>
          <div className="mb-6 grid gap-4 rounded-xl border bg-card p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <BudgetForm budget={budget} onBudget={(next) => void setBudget(next)} />
              <PincodeField
                key={pincode}
                pincode={pincode}
                onChange={(next) => setPurchase({ pincode: next })}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
              <OwnerTypeField
                value={ownerType}
                onChange={(next) => setPurchase({ ownerType: next })}
              />
              <SegmentedControl
                label="Payment"
                value={payment}
                onValueChange={(next) => setPurchase({ payment: next })}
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
              description="Enter the most you want to pay in total, up to ₹10 crore."
            />
          )}
          {usable && isPending && <CardSkeleton label="Looking for cars…" rows={4} />}
          {usable && error && <PriceProblem error={error} onRetry={() => void refetch()} />}
          {usable && !error && data && (
            <div aria-busy={isPlaceholderData} className={isPlaceholderData ? "opacity-60" : ""}>
              <Matches
                matches={data.matches}
                asOf={data.asOf}
                budget={budget}
                purchase={purchase}
              />
            </div>
          )}
        </>
      )}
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
        <NumberField label="On-road budget" unit="₹" value={draft} onChange={setDraft} />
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
