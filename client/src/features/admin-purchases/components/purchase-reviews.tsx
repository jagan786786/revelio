"use client";

import { Receipt } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { ReasonPrompt } from "@/components/shared/reason-prompt";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListState, useAdminMutation, usePagedList } from "@/features/admin-shell";
import { PurchaseLines, purchaseStatusBadge } from "@/features/purchase-reports";
import { formatDay, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import {
  adminKeys,
  fairquoteKeys,
  PURCHASE_REPORT_STATUSES,
  purchaseReports,
  purchaseReviewsQuery,
  type PurchaseDecision,
  type ReviewedPurchase,
} from "@/services/fairquote";

export function PurchaseReviews() {
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(PURCHASE_REPORT_STATUSES),
  );
  const list = usePagedList(purchaseReviewsQuery(status));
  return (
    <SectionCard icon={Receipt} title="Purchases" bodyClassName="p-0 sm:p-0">
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="Status"
          allLabel="All purchases"
          value={status}
          onChange={(next) =>
            void setStatus(PURCHASE_REPORT_STATUSES.find((one) => one === next) ?? null)
          }
          options={PURCHASE_REPORT_STATUSES.map((value) => ({
            value,
            label: purchaseStatusBadge[value].label,
          }))}
        />
      </div>
      <ListState {...list} empty={list.items.length === 0} emptyText="No purchases." />
      <ul className="divide-y">
        {list.items.map((report) => (
          <PurchaseItem key={report.id} report={report} />
        ))}
      </ul>
      <LoadMore label="Load older ones" {...list.more} />
    </SectionCard>
  );
}

function PurchaseItem({ report }: { report: ReviewedPurchase }) {
  const { label, variant } = purchaseStatusBadge[report.status];
  const { bookedOn, deliveredOn } = report;
  return (
    <li className="space-y-2 px-5 py-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{report.variantName}</h3>
        <Badge variant={variant}>{label}</Badge>
        <span className="text-xs text-muted-foreground">
          ref {report.id.slice(0, 8).toUpperCase()}
        </span>
      </div>
      <p>
        <strong className="tabular-nums">{formatRupees(report.paid)}</strong> on{" "}
        {formatDay(report.boughtOn)} at {report.showroomName}, {boughtAs[report.ownerType]},{" "}
        {report.payment}
        {bookedOn && deliveredOn
          ? `. Booked ${formatDay(bookedOn)}, delivered ${formatDay(deliveredOn)}`
          : ""}
      </p>
      <p>Evidence: {report.evidenceRef ?? "none"}</p>
      <p className="text-muted-foreground">
        {report.quote.type === "private_offer"
          ? "From a private offer of this showroom"
          : `From a quote the buyer saved${report.quotedBy ? `, from “${report.quotedBy}”` : ""}`}
      </p>
      {report.reason && <p className="rounded-lg bg-muted/60 p-3">{report.reason}</p>}
      <PurchaseLines report={report} />
      {/* Final: the buyer may have sent a better one since. */}
      {report.status !== "rejected" && <Decide key={report.version} report={report} />}
    </li>
  );
}

function Decide({ report }: { report: ReviewedPurchase }) {
  const [rejecting, setRejecting] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState("");
  // Empty, although the buyer gave one: it has to be read on the invoice.
  const [invoiceDate, setInvoiceDate] = useState("");
  const today = todayInIndia();
  const typed = report.quote.type === "saved_quote";
  const [quoteConfirmed, setQuoteConfirmed] = useState(!typed);
  const decide = useAdminMutation(
    (decision: PurchaseDecision) => purchaseReports().decidePurchase(report.id, decision),
    {
      success: (_, { decision }) =>
        decision === "approved" ? "Approved: it counts" : "Rejected: it doesn’t count",
      changes: [adminKeys.purchases, adminKeys.marketReviews, fairquoteKeys.market()],
    },
  );
  const expectedVersion = report.version;
  if (rejecting) {
    return (
      <ReasonPrompt
        question="It won’t count in any figure. The buyer reads your reason."
        confirmLabel="Reject"
        pending={decide.isPending}
        onConfirm={(reason) => decide.mutate({ decision: "rejected", expectedVersion, reason })}
        onCancel={() => setRejecting(false)}
      />
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {report.status !== "approved" && (
        <>
          <Input
            aria-label={`Invoice number for ${report.variantName} at ${report.showroomName}`}
            placeholder="Number on the invoice"
            maxLength={60}
            value={invoiceNo}
            onChange={(event) => setInvoiceNo(event.target.value)}
            className="w-full sm:w-56"
          />
          <label className="flex w-full items-center gap-2 sm:w-auto">
            Date on it
            <Input
              type="date"
              max={today}
              value={invoiceDate}
              onChange={(event) => setInvoiceDate(event.target.value)}
              className="w-auto"
            />
          </label>
          {typed && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={quoteConfirmed}
                onChange={(event) => setQuoteConfirmed(event.target.checked)}
              />
              The quote is this showroom’s too
            </label>
          )}
          <Button
            size="sm"
            disabled={
              decide.isPending ||
              !/[a-z0-9]/i.test(invoiceNo) ||
              !invoiceDate ||
              invoiceDate > today
            }
            onClick={() =>
              decide.mutate({
                ...{ decision: "approved", expectedVersion },
                ...{ invoiceNo, invoiceDate, quoteConfirmed },
              })
            }
          >
            It matches the invoice
          </Button>
        </>
      )}
      <Button size="sm" variant="outline" onClick={() => setRejecting(true)}>
        Reject
      </Button>
    </div>
  );
}
