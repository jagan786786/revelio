"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Flag, RefreshCw } from "lucide-react";
import Link from "next/link";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatMoment } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import { isLiveApi, myReportsQuery, type PriceReport } from "@/services/fairquote";
import { chargeName, statusBadge } from "./lib/describe-report";

/** What became of the prices this buyer reported. */
export function PriceReportsPage() {
  const { sessionId } = useAuth();
  const live = isLiveApi();
  const { data, isPending, isError, refetch } = useQuery({
    ...myReportsQuery(sessionId),
    enabled: live && Boolean(sessionId),
  });
  return (
    <>
      <PageHeader
        title="Reported prices"
        description="Amounts you told us are wrong, and what we found."
      />
      {!live && <NeedsLiveApi what="Reporting a price" />}
      {live && isPending && <CardSkeleton label="Loading your reports…" rows={2} />}
      {isError && (
        <EmptyState
          icon={RefreshCw}
          title="Your reports didn’t load"
          description="Please try again."
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        />
      )}
      {data?.length === 0 && (
        <EmptyState
          icon={Flag}
          title="Nothing reported"
          description="See a wrong amount? Use “Is one of our amounts wrong?” right where it is shown."
        />
      )}
      {data && data.length > 0 && (
        <SectionCard id="my-reports" icon={Flag} title="Your reports" bodyClassName="p-0 sm:p-0">
          <ul className="divide-y">
            {data.map((report) => (
              <ReportRow key={report.id} report={report} />
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}

function ReportRow({ report }: { report: PriceReport }) {
  const { label, variant } = statusBadge[report.status];
  return (
    <li className="space-y-1.5 px-5 py-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{report.reference}</h3>
        <Badge variant={variant}>{label}</Badge>
        <span className="text-xs text-muted-foreground">{formatMoment(report.createdAt)}</span>
      </div>
      <p>
        {chargeName(report)} for the {report.variantName}
        {report.showroomName && ` at ${report.showroomName}`}: we showed{" "}
        {formatRupees(report.shown)}
        {report.expected !== null && `, you expected ${formatRupees(report.expected)}`}.
      </p>
      {report.answer && <p className="rounded-lg bg-muted/60 p-3">{report.answer}</p>}
      {report.replacementOfferId !== null && (
        <Link
          href={`${purchaseHref(routes.compare, report)}&offer=${String(report.replacementOfferId)}`}
          className="font-semibold text-primary hover:underline"
        >
          See the corrected quote
        </Link>
      )}
    </li>
  );
}
