"use client";

import { ArrowLeft, ArrowRight, FileCheck2 } from "lucide-react";

import { ChargeBucketBadge } from "@/components/shared/charge-bucket-badge";
import { SourceNote } from "@/components/shared/source-note";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatRupees } from "@/lib/format";
import { summarizeQuote, type QuoteCheck } from "@/services/fairquote";

type QuoteReviewProps = {
  quote: QuoteCheck;
  onAmountChange: (lineId: string, amount: number) => void;
  onBack: () => void;
  onConfirm: () => void;
};

export function QuoteReview({ quote, onAmountChange, onBack, onConfirm }: QuoteReviewProps) {
  const { dealerTotal } = summarizeQuote(quote.lines);
  const visibleLines = quote.lines.filter(
    (line) => line.dealerAmount > 0 || line.bucket === "optional",
  );

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <FileCheck2 className="size-4 shrink-0 text-success" aria-hidden />
          <span className="truncate font-semibold">{quote.fileName}</span>
          <Badge variant="success">Ready to review</Badge>
        </div>
        <Button variant="ghost" size="sm" onClick={onBack}>
          Replace file
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Check the extracted charges</CardTitle>
          <CardDescription>Edit any amount that doesn’t match your dealer’s paper.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="hidden grid-cols-[1fr_160px] border-b pb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid">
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
            <div className="text-right">
              <span className="text-lg font-bold tabular-nums">{formatRupees(dealerTotal)}</span>
              <SourceNote className="justify-end">Dealer proforma · your review</SourceNote>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft />
          Back
        </Button>
        <Button size="lg" onClick={onConfirm}>
          Compare with fair price
          <ArrowRight />
        </Button>
      </div>
    </section>
  );
}
