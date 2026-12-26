"use client";

import { useAuth } from "@clerk/nextjs";
import { MessagesSquare } from "lucide-react";

import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePagedList } from "@/features/admin-shell";
import { formatMoment } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import { branchRequestsQuery, type DealerRequest, type Workplace } from "@/services/fairquote";
import { requestBadge } from "../lib/labels";
import { ListState } from "./list-state";

export const describePurchase = (request: DealerRequest) =>
  [
    `Bought ${boughtAs[request.ownerType]}`,
    request.payment === "loan" ? "on a loan" : "in cash",
    request.hasExchange && "with a car to trade in",
    `pincode ${request.pincode}`,
  ]
    .filter(Boolean)
    .join(", ");

export function RequestList({
  workplace,
  onOpen,
}: {
  workplace: Workplace;
  onOpen: (id: string) => void;
}) {
  const { sessionId } = useAuth();
  const list = usePagedList(branchRequestsQuery(sessionId, workplace.branchId));
  return (
    <SectionCard icon={MessagesSquare} title="Requests" bodyClassName="p-0 sm:p-0">
      <ListState
        loading={list.loading}
        error={list.failed ? new Error("These didn’t load. Reload the page.") : null}
        empty={list.items.length === 0}
        emptyText={
          workplace.role === "agent"
            ? "None of them is yours. A manager gives you requests to answer."
            : "No buyer has asked yet."
        }
      />
      <ul className="divide-y">
        {list.items.map((request) => {
          const { label, variant } = requestBadge[request.state];
          return (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm sm:px-6"
            >
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 font-bold">
                  {request.variantName} <Badge variant={variant}>{label}</Badge>
                </h3>
                <p className="mt-0.5 text-muted-foreground">{describePurchase(request)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Answer by {formatMoment(request.deadline)}
                  {request.current && `. Your price: ${formatRupees(request.current.payable)}`}
                  {request.assignedTo && `. With ${request.assignedTo.name ?? "a colleague"}`}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => onOpen(request.id)}>
                {request.state === "open" && !request.current ? "Give a price" : "Open"}
              </Button>
            </li>
          );
        })}
      </ul>
      <LoadMore label="Show older requests" {...list.more} />
    </SectionCard>
  );
}
