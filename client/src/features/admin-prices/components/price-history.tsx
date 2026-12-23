"use client";

import { History } from "lucide-react";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { ReasonPrompt } from "@/components/shared/reason-prompt";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { ListState, VersionBadge } from "@/features/admin-shell";
import { formatPeriod } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import type { PriceRecord } from "@/services/fairquote";
import { usePriceHistory } from "../hooks/use-price-history";
import { CorrectPriceForm } from "./correct-price-form";

/** Every published price, newest first, with fixes for a wrong one. */
export function PriceHistory() {
  const { list, cars, carId, setCarId, acting, act, stop, withdraw, withdrawing } =
    usePriceHistory();
  return (
    <SectionCard
      icon={History}
      title="Published prices"
      description="A wrong price is replaced or withdrawn, never deleted."
      bodyClassName="p-0 sm:p-0"
    >
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="Car"
          allLabel="All cars"
          value={carId}
          onChange={setCarId}
          options={cars.map((car) => ({ value: car.id, label: car.name }))}
        />
      </div>
      <ListState {...list} empty={list.items.length === 0} emptyText="No prices published yet." />
      <ul className="divide-y">
        {list.items.map((price) => (
          <li key={price.id} className="space-y-3 px-5 py-4 sm:px-6">
            <PriceRow price={price} onAct={act} />
            {acting?.id === price.id && acting.action === "correct" && (
              <CorrectPriceForm price={price} onDone={stop} />
            )}
            {acting?.id === price.id && acting.action === "withdraw" && (
              <ReasonPrompt
                question="Buyers stop seeing this price at once. The price before it, if there is one, applies again."
                confirmLabel="Withdraw price"
                pending={withdrawing}
                onConfirm={(reason) => withdraw({ id: price.id, reason })}
                onCancel={stop}
              />
            )}
          </li>
        ))}
      </ul>
      <LoadMore label="Load older prices" {...list.more} />
    </SectionCard>
  );
}

function PriceRow({
  price,
  onAct,
}: {
  price: PriceRecord;
  onAct: (id: number, action: "correct" | "withdraw") => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {price.variantName}
          <VersionBadge state={price.state} />
        </p>
        <p className="text-sm tabular-nums">
          {formatRupees(price.amountRupees)}{" "}
          <span className="text-muted-foreground">
            · {price.stateCode} · {formatPeriod(price.validFrom, price.validUntil)}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {price.withdrawnReason ? `Withdrawn: ${price.withdrawnReason}` : price.source}
        </p>
      </div>
      {price.state !== "withdrawn" && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => onAct(price.id, "correct")}>
            Correct
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onAct(price.id, "withdraw")}>
            Withdraw
          </Button>
        </div>
      )}
    </div>
  );
}
