"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText } from "lucide-react";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QuotationDetails } from "@/components/shared/quotation-details";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoment } from "@/lib/dates";
import {
  branchRequestQuery,
  quoteRequests,
  type DealerRequestDetail,
  type Workplace,
} from "@/services/fairquote";
import { requestBadge } from "../lib/labels";
import { AssigneeSelect } from "./assignee-select";
import { QuotationForm } from "./quotation-form";
import { describePurchase } from "./request-list";

export function RequestDetail({
  id,
  workplace,
  onClose,
}: {
  id: string;
  workplace: Workplace;
  onClose: () => void;
}) {
  const { sessionId } = useAuth();
  const { data, error } = useQuery({
    ...branchRequestQuery(sessionId, id),
    enabled: Boolean(sessionId),
  });
  const back = (
    <Button variant="outline" size="sm" onClick={onClose}>
      <ArrowLeft /> All requests
    </Button>
  );
  if (!data) {
    return error ? (
      <EmptyState
        icon={FileText}
        title="We can’t open this request"
        description={error.message}
        action={back}
      />
    ) : (
      <CardSkeleton label="Loading the request…" rows={6} />
    );
  }
  return (
    <div className="space-y-6">
      {back}
      <Request request={data} workplace={workplace} />
    </div>
  );
}

function Request({ request, workplace }: { request: DealerRequestDetail; workplace: Workplace }) {
  const { id, state, versions, variantName, deadline } = request;
  const [writing, setWriting] = useState(false);
  const { label, variant } = requestBadge[state];
  const open = state === "open";
  return (
    <>
      <SectionCard
        icon={FileText}
        title={variantName}
        description={`${describePurchase(request)}. Answer by ${formatMoment(deadline)}.`}
        aside={<Badge variant={variant}>{label}</Badge>}
      >
        <div className="space-y-4 text-sm">
          {state === "chosen" && (
            <p>
              They chose your price. Their name and how to reach them are under{" "}
              <strong>Enquiries</strong>.
            </p>
          )}
          <AssigneeSelect
            workplace={workplace}
            assignedTo={request.assignedTo}
            what="Who handles this request"
            assign={(membershipId) => quoteRequests().assignRequest(id, membershipId)}
          />
          {versions.length > 0 && open && !writing && (
            <Button variant="outline" onClick={() => setWriting(true)}>
              Change my price
            </Button>
          )}
        </div>
      </SectionCard>
      {open && (writing || versions.length === 0) && (
        // A colleague's newer version starts the form again from theirs.
        <QuotationForm
          key={versions[0]?.version ?? 0}
          request={request}
          onDone={() => setWriting(false)}
        />
      )}
      {versions.map((version, index) => (
        <SectionCard
          key={version.version}
          title={
            index === 0 ? "What the buyer sees" : `Version ${String(version.version)}, replaced`
          }
          description={`Sent ${formatMoment(version.createdAt)}`}
        >
          <QuotationDetails quotation={version} />
        </SectionCard>
      ))}
    </>
  );
}
