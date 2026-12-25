"use client";

import { ArrowRight, CarFront, Gauge, TriangleAlert } from "lucide-react";

import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { PriceProblem } from "@/features/purchase";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { routes } from "@/config/navigation";
import Link from "next/link";
import { PriceSplitBar } from "@/components/shared/price-split-bar";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { bucketMeta } from "@/components/shared/charge-bucket-meta";
import { formatFair, formatLakhRange, formatRupees } from "@/lib/format";
import { splitQuote } from "@/lib/price-split";
import { cn } from "@/lib/utils";
import {
  chargeBuckets,
  groupByBucket,
  overchargeFor,
  summarizeQuote,
  type QuoteCheck,
  type CarVariant,
  type Purchase,
} from "@/services/fairquote";
import { AmountInput } from "@/components/shared/amount-input";

type QuoteEntryProps = {
  quote: QuoteCheck;
  onVariantChange: (variantId: string) => void;
  onPurchaseChange: (purchase: Partial<Purchase>) => void;
  /** Why the fair prices didn't load, if they didn't. */
  problem?: Error | null;
  onRetry?: () => void;
  /** The amounts for this purchase are on their way: nothing to type over yet. */
  loading?: boolean;
  onAmountChange: (lineId: string, amount: number) => void;
  onConfirm: () => void;
  /** The cars to choose from (the API's catalogue when live). */
  variants: CarVariant[];
  /** True while the audit is running. */
  confirming?: boolean;
};

/**
 * The buyer copies their dealer's quote in, grouped the way the charges behave. A live
 * panel keeps the total, the fair range and what's above fair in view while they type.
 */
export function QuoteEntry({
  quote,
  onVariantChange,
  onPurchaseChange,
  problem = null,
  onRetry = () => undefined,
  loading = false,
  onAmountChange,
  onConfirm,
  variants,
  confirming = false,
}: QuoteEntryProps) {
  const summary = summarizeQuote(quote.lines);
  // Every charge this purchase can have, ₹0 included: a waived tax may still be on the paper.
  const groups = loading ? [] : groupByBucket(quote.lines);
  const overpriced = summary.overcharge > 0;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
      <div className="space-y-4">
        <SectionCard
          id="quote-car"
          icon={CarFront}
          title="Which car is on the quote?"
          description="We’ve filled in a typical Hyderabad quote. Replace each amount with your dealer’s."
        >
          <Select value={quote.fair.variantId} onValueChange={onVariantChange}>
            <SelectTrigger aria-label="Car and variant" className="h-11">
              <SelectValue placeholder="Choose a car" />
            </SelectTrigger>
            <SelectContent>
              {variants.map((car) => (
                <SelectItem key={car.id} value={car.id}>
                  {car.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="mt-4 grid gap-4 xl:grid-cols-[3fr_2fr]">
            <OwnerTypeField
              value={quote.fair.ownerType}
              onChange={(ownerType) => onPurchaseChange({ ownerType })}
            />
            <SegmentedControl
              label="Payment"
              value={quote.fair.payment}
              onValueChange={(payment) => onPurchaseChange({ payment })}
              options={[
                { value: "cash", label: "Cash" },
                { value: "loan", label: "Loan" },
              ]}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            For pincode {quote.fair.pincode}.{" "}
            <Link
              href={`${routes.settings}?tab=buying`}
              className="text-primary underline-offset-2 hover:underline"
            >
              Change it in Settings
            </Link>
          </p>
        </SectionCard>

        {problem && <PriceProblem error={problem} onRetry={onRetry} />}
        {loading && !problem && <CardSkeleton label="Loading the fair amounts…" rows={6} />}

        {groups.map(({ bucket, lines }) => {
          const meta = bucketMeta[bucket];
          const info = chargeBuckets.find((item) => item.id === bucket);
          const subtotal = lines.reduce((sum, line) => sum + line.dealerAmount, 0);
          return (
            <SectionCard
              key={bucket}
              id={`entry-${bucket}`}
              icon={meta.icon}
              tone={meta.tone}
              title={info?.title ?? bucket}
              description={meta.description}
              aside={
                <div className="text-right">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Quoted
                  </p>
                  <p className="font-extrabold tabular-nums">{formatRupees(subtotal)}</p>
                </div>
              }
              bodyClassName="py-1"
            >
              <ul className="divide-y">
                {lines.map((line) => {
                  const above = overchargeFor(line);
                  return (
                    <li
                      key={line.id}
                      className="grid grid-cols-[1fr_auto] items-center gap-4 py-3 sm:grid-cols-[1fr_11rem]"
                    >
                      <label htmlFor={`amount-${line.id}`} className="min-w-0">
                        <span className="block text-sm font-medium">{line.label}</span>
                        <span
                          className={cn(
                            "mt-0.5 block text-xs",
                            above > 0 ? "font-semibold text-danger" : "text-muted-foreground",
                          )}
                        >
                          {above > 0
                            ? `${formatRupees(above)} above fair`
                            : `Fair: ${formatFair(line)}`}
                        </span>
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                          ₹
                        </span>
                        <AmountInput
                          id={`amount-${line.id}`}
                          amount={line.dealerAmount}
                          onAmountChange={(amount) => onAmountChange(line.id, amount)}
                          className={cn(
                            "h-10 w-32 pl-7 text-right tabular-nums transition-colors sm:w-full",
                            above > 0 && "border-danger/50 bg-danger-soft/40",
                          )}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </SectionCard>
          );
        })}
      </div>

      {!loading && (
        <aside className="lg:sticky lg:top-24">
          <SectionCard
            id="live-check"
            icon={Gauge}
            title="Live check"
            description="Updates as you type."
          >
            <dl className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-sm text-muted-foreground">Total on quote</dt>
                <dd className="text-xl font-extrabold tabular-nums">
                  {formatRupees(summary.dealerTotal)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-sm text-muted-foreground">Fair on-road</dt>
                <dd className="font-bold tabular-nums">
                  {formatLakhRange(quote.fair.fairLow, quote.fair.fairHigh)}
                </dd>
              </div>
              <div
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5",
                  overpriced ? "bg-danger-soft text-danger" : "bg-success-soft text-success",
                )}
              >
                <dt className="flex items-center gap-1.5 text-sm font-semibold">
                  {overpriced && <TriangleAlert className="size-4" aria-hidden />}
                  {overpriced ? "Above fair" : "Looks fair"}
                </dt>
                <dd className="text-lg font-extrabold tabular-nums">
                  {formatRupees(summary.overcharge)}
                </dd>
              </div>
            </dl>
            <PriceSplitBar parts={splitQuote(quote.lines)} compact className="mt-5" />
            <Button
              size="lg"
              className="mt-5 h-11 w-full"
              onClick={onConfirm}
              disabled={confirming}
            >
              See the full audit
              <ArrowRight />
            </Button>
          </SectionCard>
        </aside>
      )}
    </div>
  );
}
