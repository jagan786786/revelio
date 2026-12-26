"use client";

import { useAuth } from "@clerk/nextjs";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChartNoAxesColumn } from "lucide-react";
import { useId, useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays, formatDay, todayInIndia } from "@/lib/dates";
import { branchReportQuery } from "@/services/fairquote";

/** "4 of 10 (40%)": never a percentage without what it is of. */
const share = (part: number, whole: number) =>
  whole === 0
    ? "none to count"
    : `${String(part)} of ${String(whole)} (${String(Math.round((part / whole) * 100))}%)`;

/** What came in during the period, and what became of just that. */
export function BranchReportCard({ branchId }: { branchId: string }) {
  const { sessionId } = useAuth();
  const id = useId();
  const [period, setPeriod] = useState(() => {
    const to = todayInIndia();
    return { from: addDays(to, -29), to };
  });
  const report = useQuery({
    ...branchReportQuery(sessionId, branchId, period.from, period.to),
    enabled: Boolean(sessionId && period.from && period.to),
    placeholderData: keepPreviousData,
  });
  const { data } = report;
  const rows = data && [
    ["Price requests received", String(data.requests.received)],
    ["You gave a price", share(data.requests.answered, data.requests.received)],
    ["They chose you", share(data.requests.chosen, data.requests.received)],
    ["Enquiries received", String(data.leads.received)],
    ["You got in touch", share(data.leads.contacted, data.leads.received)],
    ["Purchases the buyer confirmed", share(data.leads.purchased, data.leads.received)],
    ["Test drives booked", String(data.testDrives.booked)],
    ["Test drives done", share(data.testDrives.done, data.testDrives.booked)],
  ];
  return (
    <SectionCard
      id="report"
      icon={ChartNoAxesColumn}
      title="How it’s going"
      description={
        data &&
        `Requests, enquiries and test drives that came in from ${formatDay(data.period.from)} to ${formatDay(data.period.to)}, and what has become of them.`
      }
    >
      <div className="mb-4 flex flex-wrap gap-3">
        {(["from", "to"] as const).map((end) => (
          <div key={end} className="space-y-1.5">
            <Label htmlFor={`${id}-${end}`}>{end === "from" ? "From" : "To"}</Label>
            <Input
              id={`${id}-${end}`}
              type="date"
              value={period[end]}
              onChange={(event) => setPeriod({ ...period, [end]: event.target.value })}
            />
          </div>
        ))}
      </div>
      {report.error && (
        <p role="alert" className="text-sm text-destructive">
          {report.error.message}
        </p>
      )}
      {rows && (
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-b py-1.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </SectionCard>
  );
}
