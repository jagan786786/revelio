"use client";

import { ArrowRight } from "lucide-react";

import { ChargeBucketBadge } from "@/components/shared/charge-bucket-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRupees } from "@/lib/format";
import { cars, summarizeQuote, type QuoteCheck } from "@/services/fairquote";

type QuoteEntryProps = {
  quote: QuoteCheck;
  onVariantChange: (variantId: string) => void;
  onAmountChange: (lineId: string, amount: number) => void;
  onConfirm: () => void;
};

/** The buyer types in the amounts from their dealer's quote, line by line. */
export function QuoteEntry({ quote, onVariantChange, onAmountChange, onConfirm }: QuoteEntryProps) {
  const { dealerTotal } = summarizeQuote(quote.lines);
  const visibleLines = quote.lines.filter(
    (line) => line.dealerAmount > 0 || line.bucket === "optional",
  );

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <Card>
        <CardHeader className="space-y-4 pb-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-variant">Car and variant</Label>
            <Select value={quote.fair.variantId} onValueChange={onVariantChange}>
              <SelectTrigger id="quote-variant" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {cars.map((car) => (
                  <SelectItem key={car.id} value={car.id}>
                    {car.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <CardTitle className="text-lg">What did the dealer quote?</CardTitle>
            <CardDescription className="mt-1">
              We’ve filled in a typical Hyderabad quote for this car. Replace each amount with the
              number on your dealer’s paper.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="hidden grid-cols-[1fr_160px] border-b pb-2 text-sm text-muted-foreground sm:grid">
            <span>Quote line</span>
            <span className="text-right">Dealer quoted</span>
          </div>
          <ul className="divide-y">
            {visibleLines.map((line) => (
              <li
                key={line.id}
                className="grid grid-cols-[1fr_auto] items-center gap-4 py-3 sm:grid-cols-[1fr_160px]"
              >
                <label htmlFor={`amount-${line.id}`} className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {line.label}
                    <ChargeBucketBadge bucket={line.bucket} />
                  </span>
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id={`amount-${line.id}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={line.dealerAmount}
                    onChange={(event) =>
                      onAmountChange(line.id, Math.max(Number(event.target.value) || 0, 0))
                    }
                    className="h-10 w-32 pl-7 text-right tabular-nums sm:w-full"
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t pt-4">
            <span className="font-semibold">Total on quote</span>
            <span className="text-lg font-bold tabular-nums">{formatRupees(dealerTotal)}</span>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="lg" className="w-full sm:w-auto" onClick={onConfirm}>
          Compare with fair price
          <ArrowRight />
        </Button>
      </div>
    </section>
  );
}
