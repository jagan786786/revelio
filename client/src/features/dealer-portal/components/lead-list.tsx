"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Download, Inbox } from "lucide-react";

import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePagedList } from "@/features/admin-shell";
import { formatMoment } from "@/lib/dates";
import { downloadText } from "@/lib/download";
import {
  dealers,
  leadQuery,
  leadsQuery,
  type Lead,
  type LeadStep,
  type Workplace,
} from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { saleBadge } from "../lib/labels";
import { AssigneeSelect } from "./assignee-select";
import { ListState } from "./list-state";
import { ShowNumber } from "./show-number";

const PREFERS = { call: "a phone call", whatsapp: "WhatsApp", email: "email" } as const;

export function LeadList({ workplace, first }: { workplace: Workplace; first: string | null }) {
  const { sessionId } = useAuth();
  const { branchId, role } = workplace;
  const list = usePagedList(leadsQuery(sessionId, branchId));
  const asked = useQuery({
    ...leadQuery(sessionId, first ?? ""),
    enabled: Boolean(sessionId && first),
  });
  const leads = asked.data
    ? [asked.data, ...list.items.filter((lead) => lead.id !== asked.data.id)]
    : list.items;
  const download = useDealerMutation(
    () => dealers().exportLeads(branchId),
    "Downloaded",
    (csv) => downloadText(csv, "enquiries.csv"),
  );
  return (
    <SectionCard
      icon={Inbox}
      title="Your enquiries"
      aside={
        role !== "agent" && (
          <Button
            size="sm"
            variant="outline"
            disabled={download.isPending}
            onClick={() => download.mutate()}
          >
            <Download /> Download
          </Button>
        )
      }
      bodyClassName="p-0 sm:p-0"
    >
      <ListState
        loading={list.loading}
        error={list.failed ? new Error("These didn’t load. Reload the page.") : null}
        empty={leads.length === 0}
        emptyText={
          role === "agent"
            ? "None of them is yours. A manager gives you enquiries to follow up."
            : "No enquiries yet."
        }
      />
      <ul className="divide-y">
        {leads.map((lead) => (
          <LeadItem key={lead.id} lead={lead} workplace={workplace} />
        ))}
      </ul>
      <LoadMore label="Show older enquiries" {...list.more} />
    </SectionCard>
  );
}

function LeadItem({ lead, workplace }: { lead: Lead; workplace: Workplace }) {
  const progress = useDealerMutation(
    (step: LeadStep) => dealers().progressLead(lead.id, step),
    "Saved",
  );
  const sale = lead.sale && saleBadge[lead.sale];
  const closed = lead.status === "closed";
  return (
    <li className="space-y-3 px-5 py-4 text-sm sm:px-6">
      <div>
        <h3 className="flex flex-wrap items-center gap-2 font-bold">
          {lead.buyerName}
          {lead.quoteRequestId && <Badge variant="info">Chose your price</Badge>}
          {sale && <Badge variant={sale.variant}>{sale.label}</Badge>}
          {closed && <Badge variant="muted">Closed</Badge>}
        </h3>
        <p className="mt-0.5 text-muted-foreground">
          {lead.variantName}. Prefers {PREFERS[lead.preferredContact]}.
        </p>
        {lead.message && <p className="mt-1">“{lead.message}”</p>}
        <p className="mt-0.5 text-xs text-muted-foreground">
          Came {formatMoment(lead.createdAt)}, ref {lead.id.slice(0, 8).toUpperCase()}
          {lead.contactedAt && `. You got in touch ${formatMoment(lead.contactedAt)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!closed && (
          <ShowNumber buyerName={lead.buyerName} view={() => dealers().viewLeadContact(lead.id)} />
        )}
        {!lead.contactedAt && (
          <Button
            size="sm"
            variant="outline"
            disabled={progress.isPending}
            onClick={() => progress.mutate("contacted")}
          >
            We’ve talked
          </Button>
        )}
        {!lead.sale && (
          <Button
            size="sm"
            variant="outline"
            disabled={progress.isPending}
            onClick={() => progress.mutate("sold")}
          >
            They bought it
          </Button>
        )}
        <AssigneeSelect
          workplace={workplace}
          assignedTo={lead.assignedTo}
          what={`Who handles the enquiry of ${lead.buyerName}`}
          assign={(membershipId) => dealers().assignLead(lead.id, membershipId)}
        />
      </div>
    </li>
  );
}
