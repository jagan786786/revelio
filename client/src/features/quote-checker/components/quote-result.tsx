"use client";

import { Check, MessageCircle, PencilLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { summarizeQuote, type QuoteCheck } from "@/services/fairquote";
import { ComparisonTable } from "./comparison-table";
import { SavingsSummary } from "./savings-summary";

export function QuoteResult({ quote, onEdit }: { quote: QuoteCheck; onEdit: () => void }) {
  const summary = summarizeQuote(quote.lines);
  const { copied, copy } = useCopyToClipboard();

  const shareText = [
    `FairQuote check — ${quote.fair.variant.name}`,
    `Dealer quote: ${formatRupees(summary.dealerTotal)}`,
    `Fair on-road: ${formatLakhRange(quote.fair.fairLow, quote.fair.fairHigh)}`,
    ...summary.flaggedLines.map(
      (line) =>
        `• ${line.label}: ${formatRupees(line.dealerAmount)} (fair ${formatRupees(line.fairAmount)})`,
    ),
  ].join("\n");

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
      <Card className="order-2 lg:order-1">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">{quote.fair.variant.name}</CardTitle>
          <CardDescription>
            Every line on your quote next to what a fair quote looks like.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ComparisonTable lines={quote.lines} />
        </CardContent>
      </Card>
      <div className="order-1 lg:sticky lg:top-24 lg:order-2">
        <SavingsSummary
          fair={quote.fair}
          summary={summary}
          secondaryActions={
            <div className="grid grid-cols-2 gap-2">
              <Button variant="ghost" onClick={() => copy(shareText, "Summary copied")}>
                {copied ? <Check /> : <MessageCircle />}
                {copied ? "Copied" : "Copy summary"}
              </Button>
              <Button variant="ghost" onClick={onEdit}>
                <PencilLine />
                Edit amounts
              </Button>
            </div>
          }
        />
      </div>
    </div>
  );
}
