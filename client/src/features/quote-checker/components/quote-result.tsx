"use client";

import type { ReactNode } from "react";

import { fairAmounts, ReportPrice } from "@/features/price-reports";
import { boughtAs } from "@/lib/owner-type";
import {
  Check,
  FileText,
  IndianRupee,
  ListChecks,
  MessageCircle,
  PencilLine,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { PriceSplitBar } from "@/components/shared/price-split-bar";
import { SectionCard } from "@/components/shared/section-card";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { formatFair, formatLakhRange, formatRupees } from "@/lib/format";
import { splitQuote } from "@/lib/price-split";
import { summarizeQuote, type QuoteCheck } from "@/services/fairquote";
import { AuditedLinesTable } from "@/components/shared/audited-lines-table";
import { SavingsSummary } from "./savings-summary";

type QuoteResultProps = {
  quote: QuoteCheck;
  onEdit: () => void;
  /** Saving it, under the lines. */
  keep?: ReactNode;
};

export function QuoteResult({ quote, onEdit, keep }: QuoteResultProps) {
  const summary = summarizeQuote(quote.lines);
  const { copied, copy } = useCopyToClipboard();

  const shareText = [
    `FairQuote check — ${quote.fair.variant.name}`,
    `Dealer quote: ${formatRupees(summary.dealerTotal)}`,
    `Fair on-road: ${formatLakhRange(quote.fair.fairLow, quote.fair.fairHigh)}`,
    ...summary.flaggedLines.map(
      (line) => `• ${line.label}: ${formatRupees(line.dealerAmount)} (fair ${formatFair(line)})`,
    ),
  ].join("\n");

  const overpriced = summary.overcharge > 0;

  return (
    <div className="space-y-6">
      <StatGrid>
        <StatTile
          icon={FileText}
          tone="neutral"
          label="Dealer quote"
          value={formatRupees(summary.dealerTotal)}
          hint={quote.fair.variant.name}
        />
        <StatTile
          icon={IndianRupee}
          label="Fair on-road"
          value={formatLakhRange(quote.fair.fairLow, quote.fair.fairHigh)}
          hint={`Pincode ${quote.fair.pincode}, ${boughtAs[quote.fair.ownerType]}, ${quote.fair.payment === "loan" ? "on a loan" : "in cash"}`}
        />
        <StatTile
          icon={TriangleAlert}
          tone={overpriced ? "danger" : "success"}
          label="Above fair"
          value={formatRupees(summary.overcharge)}
          hint={overpriced ? "Room to negotiate" : "Nothing to question"}
        />
        <StatTile
          icon={ListChecks}
          tone={overpriced ? "warning" : "success"}
          label="Lines to question"
          value={`${String(summary.flaggedLines.length)} of ${String(quote.lines.filter((line) => line.dealerAmount > 0).length)}`}
          hint="Each has a script"
        />
      </StatGrid>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="order-2 space-y-4 lg:order-1">
          <SectionCard
            id="quote-split"
            icon={FileText}
            tone="neutral"
            title="What the dealer’s total is made of"
            description="Red is dealer add-ons, which you can refuse."
          >
            <PriceSplitBar parts={splitQuote(quote.lines)} />
          </SectionCard>
          <SectionCard
            id="line-by-line"
            icon={ListChecks}
            title="Line by line"
            description="Open a row for the reason and what to say."
          >
            <AuditedLinesTable lines={quote.lines} />
          </SectionCard>
          {keep}
          <ReportPrice
            subject={{
              purchase: quote.fair,
              on: { type: "fair_price" },
              amounts: fairAmounts(quote.lines),
            }}
          />
        </div>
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
    </div>
  );
}
