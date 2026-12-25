"use client";

import { Flag } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListState, useAdminMutation, usePagedList } from "@/features/admin-shell";
import { chargeName, statusBadge } from "@/features/price-reports";
import { formatMoment } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import {
  adminKeys,
  priceReports,
  REPORT_STATUSES,
  staffReportsQuery,
  type ReportAnswer,
  type ReportStatus,
  type StaffReport,
} from "@/services/fairquote";

export function ReportsScreen() {
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(REPORT_STATUSES));
  const list = usePagedList(staffReportsQuery(status));
  return (
    <SectionCard icon={Flag} title="Reports" bodyClassName="p-0 sm:p-0">
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="Status"
          allLabel="All reports"
          value={status}
          onChange={(next) => void setStatus(next as ReportStatus | null)}
          options={REPORT_STATUSES.map((value) => ({ value, label: statusBadge[value].label }))}
        />
      </div>
      <ListState {...list} empty={list.items.length === 0} emptyText="No reports." />
      <ul className="divide-y">
        {list.items.map((report) => (
          <ReportItem key={report.id} report={report} />
        ))}
      </ul>
      <LoadMore label="Load older reports" {...list.more} />
    </SectionCard>
  );
}

function ReportItem({ report }: { report: StaffReport }) {
  const { label, variant } = statusBadge[report.status];
  const open = report.status === "received" || report.status === "in_review";
  return (
    <li className="space-y-2 px-5 py-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{report.reference}</h3>
        <Badge variant={variant}>{label}</Badge>
        <span className="text-xs text-muted-foreground">{formatMoment(report.createdAt)}</span>
      </div>
      <p>
        <strong>{chargeName(report)}</strong>, {report.variantName}, {boughtAs[report.ownerType]},{" "}
        {report.payment}, pincode {report.pincode}
        {report.showroomName ? `, quote of ${report.showroomName}` : ", our fair price"}
      </p>
      <p>
        We show {formatRupees(report.shown)}
        {report.expected !== null && `; they expect ${formatRupees(report.expected)}`}.
      </p>
      {report.message && <p className="text-muted-foreground">“{report.message}”</p>}
      {report.answer && <p className="rounded-lg bg-muted/60 p-3">{report.answer}</p>}
      {open && <AnswerForm report={report} />}
    </li>
  );
}

function AnswerForm({ report }: { report: StaffReport }) {
  const [answer, setAnswer] = useState("");
  const send = useAdminMutation(
    (change: ReportAnswer) => priceReports().answerReport(report.id, change),
    {
      success: () => `${report.reference} updated`,
      changes: [adminKeys.priceReports],
    },
  );
  const move = (status: ReportAnswer["status"]) =>
    send.mutate({ expectedVersion: report.version, status, answer: answer.trim() || null });
  const written = answer.trim().length >= 3;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        aria-label={`Answer to ${report.reference}`}
        placeholder="What you found. The buyer reads this."
        maxLength={500}
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
        className="min-w-60 flex-1"
      />
      {report.status === "received" && (
        <Button
          size="sm"
          variant="outline"
          disabled={send.isPending}
          onClick={() => move("in_review")}
        >
          I’m on it
        </Button>
      )}
      <Button size="sm" disabled={send.isPending || !written} onClick={() => move("corrected")}>
        Corrected
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={send.isPending || !written}
        onClick={() => move("not_changed")}
      >
        Not changed
      </Button>
    </div>
  );
}
