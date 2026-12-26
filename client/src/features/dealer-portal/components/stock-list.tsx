"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Warehouse } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoment } from "@/lib/dates";
import { inventory, stockQuery, type CarStock, type StockCount } from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { ListState } from "./list-state";

export function StockList({ branchId }: { branchId: string }) {
  const { sessionId } = useAuth();
  const stock = useQuery({ ...stockQuery(sessionId, branchId), enabled: Boolean(sessionId) });
  const cars = stock.data ?? [];
  const old = cars.filter((car) => car.stock?.needsRecheck).length;
  return (
    <SectionCard
      icon={Warehouse}
      title="Your cars"
      description={
        old > 0
          ? `${String(old)} counted more than a week ago. Buyers are told to ask until you check again.`
          : "Count each car at least once a week."
      }
      bodyClassName="p-0 sm:p-0"
    >
      <ListState
        loading={stock.isPending}
        error={stock.data ? null : stock.error}
        empty={cars.length === 0}
        emptyText="There are no cars of your brand here yet."
      />
      <ul className="divide-y">
        {cars.map((car) => (
          // A new count by somebody else starts the boxes again.
          <StockRow
            key={`${car.variantId}:${String(car.stock?.version ?? 0)}`}
            branchId={branchId}
            car={car}
          />
        ))}
      </ul>
    </SectionCard>
  );
}

function StockRow({ branchId, car }: { branchId: string; car: CarStock }) {
  const { variantId, variantName, stock } = car;
  const [available, setAvailable] = useState(stock ? String(stock.available) : "");
  const [waiting, setWaiting] = useState(
    stock?.waitingDays == null ? "" : String(stock.waitingDays),
  );
  const save = useDealerMutation(
    (count: StockCount) => inventory().saveStock(branchId, variantId, count),
    `${variantName} saved`,
  );
  const digits = (text: string) => text.replace(/\D/g, "");
  return (
    <li>
      <form
        className="flex flex-wrap items-end justify-between gap-3 px-5 py-4 text-sm sm:px-6"
        aria-label={`Stock of the ${variantName}`}
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({
            available: Number(available),
            waitingDays: waiting === "" ? null : Number(waiting),
            expectedVersion: stock?.version ?? 0,
          });
        }}
      >
        <div className="min-w-0">
          <h3 className="font-bold">{variantName}</h3>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            {stock ? `Counted ${formatMoment(stock.confirmedAt)}` : "Not counted yet"}
            {stock?.needsRecheck && <Badge variant="warning">Check again</Badge>}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="block text-xs font-medium">In stock</span>
            <Input
              inputMode="numeric"
              maxLength={4}
              value={available}
              onChange={(event) => setAvailable(digits(event.target.value))}
              className="w-20 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs font-medium">Waiting (days)</span>
            <Input
              inputMode="numeric"
              maxLength={3}
              value={waiting}
              onChange={(event) => setWaiting(digits(event.target.value))}
              className="w-24 tabular-nums"
            />
          </label>
          <Button type="submit" variant="outline" disabled={save.isPending || available === ""}>
            {stock ? "Confirm" : "Save"}
          </Button>
        </div>
      </form>
    </li>
  );
}
