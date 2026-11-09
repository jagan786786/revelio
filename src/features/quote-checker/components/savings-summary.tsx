import { CheckCircle2, ClipboardCheck, Store, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CountUpRupees } from "@/components/shared/count-up";
import { SourceNote } from "@/components/shared/source-note";
import { FairMark, Struck } from "@/components/shared/pen-marks";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/navigation";
import { formatLakhRange, formatLakhs } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FairPrice, QuoteSummary } from "@/services/fairquote";

type SavingsSummaryProps = {
  fair: FairPrice;
  summary: QuoteSummary;
  secondaryActions?: ReactNode;
};

export function SavingsSummary({ fair, summary, secondaryActions }: SavingsSummaryProps) {
  const overpriced = summary.overcharge > 0;

  return (
    <Card className="paper overflow-hidden border-0">
      <CardContent className="space-y-6 p-6 sm:p-7">
        <div>
          <p
            className={cn(
              "flex items-center gap-2 text-sm font-semibold",
              overpriced ? "text-danger" : "text-success",
            )}
          >
            {overpriced ? (
              <TriangleAlert className="size-4" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
            {overpriced ? "To question on this quote" : "This quote looks fair"}
          </p>
          <p
            className={cn(
              "font-display mt-2 text-5xl leading-none",
              overpriced ? "text-danger" : "text-success",
            )}
          >
            <CountUpRupees value={summary.overcharge} />
          </p>
          <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
            {overpriced
              ? `Across ${summary.flaggedLines.length} charge${summary.flaggedLines.length === 1 ? "" : "s"} you can question or remove.`
              : "Nothing is above the fair amount. Negotiate on extras only."}
          </p>
        </div>
        <dl className="divide-y divide-dashed border-y border-dashed">
          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="text-sm text-muted-foreground">
              Dealer quote
              <SourceNote>Your reviewed proforma</SourceNote>
            </dt>
            <dd className="text-lg font-bold tabular-nums">
              {overpriced ? (
                <Struck>{formatLakhs(summary.dealerTotal)}</Struck>
              ) : (
                formatLakhs(summary.dealerTotal)
              )}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="text-sm text-muted-foreground">
              Fair on-road
              <SourceNote>{fair.sourceNote}</SourceNote>
            </dt>
            <dd className="whitespace-nowrap text-lg font-bold tabular-nums">
              <FairMark>{formatLakhRange(fair.fairLow, fair.fairHigh)}</FairMark>
            </dd>
          </div>
        </dl>
        <div className="space-y-2">
          <Button asChild size="lg" className="w-full">
            <Link href={routes.negotiationPack}>
              <ClipboardCheck />
              Get negotiation pack
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href={routes.compare}>
              <Store />
              Compare nearby showrooms
            </Link>
          </Button>
          {secondaryActions}
        </div>
      </CardContent>
    </Card>
  );
}
