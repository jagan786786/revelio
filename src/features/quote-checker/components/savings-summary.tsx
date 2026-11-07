import { CheckCircle2, ClipboardCheck, Store, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CountUpRupees } from "@/components/shared/count-up";
import { SourceNote } from "@/components/shared/source-note";
import { Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/navigation";
import { formatLakhRange, formatLakhs } from "@/lib/format";
import type { FairPrice, QuoteSummary } from "@/services/fairquote";

type SavingsSummaryProps = {
  fair: FairPrice;
  summary: QuoteSummary;
  secondaryActions?: ReactNode;
};

export function SavingsSummary({ fair, summary, secondaryActions }: SavingsSummaryProps) {
  const overpriced = summary.overcharge > 0;

  return (
    <Card className={overpriced ? "border-warning/40" : "border-success/40"}>
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div>
          <p
            className={`flex items-center gap-2 text-sm font-semibold ${overpriced ? "text-warning-foreground" : "text-success"}`}
          >
            {overpriced ? (
              <TriangleAlert className="size-4" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
            {overpriced ? "Above the fair estimate" : "This quote looks fair"}
          </p>
          <p className="mt-3 text-4xl font-bold tracking-tight">
            <CountUpRupees value={summary.overcharge} />
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {overpriced
              ? `across ${summary.flaggedLines.length} charge${summary.flaggedLines.length === 1 ? "" : "s"} you can question or remove`
              : "Nothing above the fair amount — you're good to negotiate on extras only."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 border-t pt-4">
          <Stat
            label="Dealer quote"
            value={formatLakhs(summary.dealerTotal)}
            note={<SourceNote>Your reviewed proforma</SourceNote>}
          />
          <Stat
            label="Fair on-road"
            value={formatLakhRange(fair.fairLow, fair.fairHigh)}
            note={<SourceNote>{fair.sourceNote}</SourceNote>}
          />
        </div>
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
