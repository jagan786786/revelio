"use client";

import { Receipt, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import type { PurchaseReport } from "@/services/fairquote";
import { useMyPurchases, useWithdrawPurchase } from "../hooks/use-my-purchases";
import { purchaseStatusBadge } from "../lib/status";
import { PurchaseLines } from "./purchase-lines";

export function MyPurchases() {
  const { reports, failed, retry, more } = useMyPurchases();
  if (failed) {
    return (
      <EmptyState
        icon={RefreshCw}
        title="Your purchases didn’t load"
        description="Please try again."
        action={<Button onClick={retry}>Try again</Button>}
      />
    );
  }
  if (!reports) return <CardSkeleton label="Loading what you paid…" rows={2} />;
  if (reports.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="Nothing shared yet"
        description="Bought a car? Open the quote you accepted and press “I bought this car”."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline">
              <Link href={routes.savedQuotes}>Saved quotes</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={routes.quoteRequests}>Private offers</Link>
            </Button>
          </div>
        }
      />
    );
  }
  return (
    <SectionCard id="my-purchases" icon={Receipt} title="Shared" bodyClassName="p-0 sm:p-0">
      <ul className="divide-y">
        {reports.map((report) => (
          <PurchaseRow key={report.id} report={report} />
        ))}
      </ul>
      <LoadMore label="Show older ones" {...more} />
    </SectionCard>
  );
}

function PurchaseRow({ report }: { report: PurchaseReport }) {
  const { label, variant } = purchaseStatusBadge[report.status];
  const gone = report.withdrawnAt !== null;
  return (
    <li className="space-y-2 px-5 py-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{report.variantName}</h3>
        <Badge variant={gone ? "muted" : variant}>{gone ? "Taken back" : label}</Badge>
      </div>
      {gone ? (
        <p className="text-muted-foreground">
          It no longer counts in any figure. You can share this purchase again.
        </p>
      ) : (
        <>
          <p>
            <strong className="tabular-nums">{formatRupees(report.paid)}</strong> on{" "}
            {formatDay(report.boughtOn)} at {report.showroomName}, bought{" "}
            {boughtAs[report.ownerType]}
          </p>
          {report.reason && <p className="rounded-lg bg-muted/60 p-3">{report.reason}</p>}
          <PurchaseLines report={report} />
          <TakeBack report={report} />
        </>
      )}
    </li>
  );
}

function TakeBack({ report }: { report: PurchaseReport }) {
  const [asking, setAsking] = useState(false);
  const withdraw = useWithdrawPurchase();
  if (!asking) {
    return (
      <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAsking(true)}>
        Take it back
      </Button>
    );
  }
  return (
    <div role="group" aria-label={`Take back ${report.variantName}?`} className="space-y-2">
      <p>Take it out of our figures? You can share it again later.</p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate(report.id)}
        >
          Take it back
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
