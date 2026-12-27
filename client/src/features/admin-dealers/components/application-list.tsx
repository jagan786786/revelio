"use client";

import { BadgeCheck } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { ListState, useAdminMutation, usePagedList } from "@/features/admin-shell";
import { formatMoment } from "@/lib/dates";
import {
  DEALER_STATUSES,
  dealerApplicationsQuery,
  dealers,
  fairquoteKeys,
  type DealerApplication,
  type DealerDecision,
  type DealerStatus,
} from "@/services/fairquote";
import { DecisionButtons } from "./decision-buttons";

const BADGE = {
  pending: { label: "Waiting for you", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "muted" },
  suspended: { label: "Suspended", variant: "danger" },
} as const satisfies Record<DealerStatus, { label: string; variant: string }>;

export function ApplicationList() {
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(DEALER_STATUSES));
  const list = usePagedList(dealerApplicationsQuery(status));
  return (
    <SectionCard icon={BadgeCheck} title="Applications" bodyClassName="p-0 sm:p-0">
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="Status"
          allLabel="All dealers"
          value={status}
          onChange={(next) => void setStatus(next as DealerStatus | null)}
          options={DEALER_STATUSES.map((value) => ({ value, label: BADGE[value].label }))}
        />
      </div>
      <ListState {...list} empty={list.items.length === 0} emptyText="No dealers." />
      <ul className="divide-y">
        {list.items.map((application) => (
          <Application key={application.id} application={application} />
        ))}
      </ul>
      <LoadMore label="Load older applications" {...list.more} />
    </SectionCard>
  );
}

const changes = [fairquoteKeys.dealerApplications()];

function Application({ application }: { application: DealerApplication }) {
  const { id, businessName, status, version, branches } = application;
  const { label, variant } = BADGE[status];
  const decide = useAdminMutation(
    (decision: DealerDecision<"approved" | "rejected" | "suspended">) =>
      dealers().decideDealer(id, decision),
    { success: () => `${businessName} updated`, changes },
  );
  return (
    <li className="space-y-3 px-5 py-4 text-sm sm:px-6">
      <h3 className="flex flex-wrap items-center gap-2 font-bold">
        {businessName} <Badge variant={variant}>{label}</Badge>
        <span className="text-xs font-normal text-muted-foreground">
          {formatMoment(application.createdAt)}
        </span>
      </h3>
      <p>
        GSTIN {application.gstin ?? "removed"}. Contact: {application.contactName ?? "removed"},{" "}
        {application.contactPhone ?? "no number"}
      </p>
      <Evidence text={application.evidenceRef} />
      {application.reason && <p className="text-muted-foreground">Why: {application.reason}</p>}
      <DecisionButtons
        name={businessName}
        pending={decide.isPending}
        options={
          status === "pending"
            ? ["approved", "rejected"]
            : status === "approved"
              ? ["suspended"]
              : status === "suspended"
                ? ["approved"]
                : []
        }
        howToCheck="GSTIN active on the GST portal, agreement names them"
        onDecide={(decision, reason, checked) =>
          decide.mutate({ decision, reason, checked, version })
        }
      />
      {branches.length > 0 && (
        <ul className="space-y-3 border-l-2 pl-4">
          {branches.map((branch) => (
            <Branch key={branch.id} branch={branch} active={status === "approved"} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Branch({
  branch,
  active,
}: {
  branch: DealerApplication["branches"][number];
  /** Showrooms are looked at once the dealer is approved. */
  active: boolean;
}) {
  const { id, version, status, showroomName } = branch;
  const { label, variant } = BADGE[status];
  const decide = useAdminMutation(
    (decision: DealerDecision<"approved" | "rejected">) => dealers().decideBranch(id, decision),
    { success: () => `${showroomName} updated`, changes },
  );
  return (
    <li className="space-y-2">
      <p className="flex flex-wrap items-center gap-2">
        <strong>{showroomName}</strong> {branch.brand}, {branch.area}
        <Badge variant={variant}>{label}</Badge>
      </p>
      <Evidence text={branch.evidenceRef} />
      {branch.reason && <p className="text-muted-foreground">Why: {branch.reason}</p>}
      {active && (
        <DecisionButtons
          name={showroomName}
          pending={decide.isPending}
          options={
            status === "pending" ? ["approved", "rejected"] : status === "approved" ? ["ended"] : []
          }
          howToCheck="Agreement seen, rang the showroom on the number we have"
          onDecide={(decision, reason, checked) =>
            decide.mutate({
              decision: decision === "approved" ? "approved" : "rejected",
              ...{ reason, checked },
              version,
            })
          }
        />
      )}
    </li>
  );
}

/** As text: it was typed by somebody we don't know yet, so it is never a link to press. */
function Evidence({ text }: { text: string | null }) {
  return (
    <p className="break-all">
      <strong>Papers:</strong> {text ?? "removed"}
    </p>
  );
}
