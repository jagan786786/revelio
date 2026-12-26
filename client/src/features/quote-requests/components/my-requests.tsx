"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery } from "@tanstack/react-query";
import { History } from "lucide-react";

import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoment } from "@/lib/dates";
import { quoteRequestsQuery } from "@/services/fairquote";
import { stateBadge } from "../lib/state";

export function MyRequests({ onOpen }: { onOpen: (id: string) => void }) {
  const { sessionId } = useAuth();
  const list = useInfiniteQuery({ ...quoteRequestsQuery(sessionId), enabled: Boolean(sessionId) });
  const requests = list.data?.pages.flatMap((page) => page.items) ?? [];
  if (list.error && !list.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {list.error.message}
      </p>
    );
  }
  if (requests.length === 0) return null;
  return (
    <SectionCard icon={History} title="Your requests" bodyClassName="p-0 sm:p-0">
      <ul className="divide-y">
        {requests.map((request) => {
          const { label, variant } = stateBadge[request.state];
          return (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm sm:px-6"
            >
              <div>
                <h3 className="flex flex-wrap items-center gap-2 font-bold">
                  {request.variantName} <Badge variant={variant}>{label}</Badge>
                </h3>
                <p className="mt-0.5 text-muted-foreground">
                  {request.answered} of {request.asked} answered. Deadline{" "}
                  {formatMoment(request.deadline)}.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => onOpen(request.id)}>
                See prices
              </Button>
            </li>
          );
        })}
      </ul>
      <LoadMore
        label="Show older requests"
        hasMore={list.hasNextPage}
        loading={list.isFetchingNextPage}
        failed={list.isFetchNextPageError}
        onLoad={() => void list.fetchNextPage()}
      />
    </SectionCard>
  );
}
