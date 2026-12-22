"use client";

import { Inbox, Phone } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { useInbox } from "../hooks/use-inbox";
import { INBOX_FILTERS, type InboxFilter } from "../hooks/use-inbox";

const filterLabel: Record<InboxFilter, string> = {
  new: "New",
  sent: "Passed on",
  closed: "Closed",
  all: "All",
};
const when = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** The inbox list (view): filter tabs, and each enquiry with the buyer's consented contact. */
export function InboxView({ state }: { state: ReturnType<typeof useInbox> }) {
  const { filter, setFilter, enquiries, loading, failed, moving, markSent, close } = state;
  const { hasMore, loadingMore, loadMoreFailed, loadMore } = state;

  return (
    <SectionCard
      icon={Inbox}
      title="Enquiries"
      description="Pass each one to its showroom, then mark it. Buyers are told at each step."
      bodyClassName="p-0 sm:p-0"
    >
      <div
        role="tablist"
        aria-label="Filter by status"
        className="flex gap-1 border-b px-5 py-2 sm:px-6"
      >
        {INBOX_FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={filter === option}
            onClick={() => setFilter(option)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium",
              filter === option
                ? "bg-accent text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {filterLabel[option]}
          </button>
        ))}
      </div>
      {loading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
      {failed && (
        <p className="p-6 text-sm text-destructive">
          The inbox didn’t load. Check you’re on the admin network, then reload.
        </p>
      )}
      {!loading && !failed && enquiries.length === 0 && (
        <EmptyState
          icon={Inbox}
          title="Nothing here"
          description="No enquiries with this status."
        />
      )}
      {enquiries.length > 0 && (
        <ul className="divide-y">
          {enquiries.map((e) => (
            <li key={e.id} className="space-y-2 px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {e.showroomName} · <span className="font-normal">{e.variantName}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {when.format(new Date(e.createdAt))} · ref {e.id.slice(0, 8).toUpperCase()}
                    {e.consentedAt ? " · consent given" : " · no consent on record: don’t share"}
                  </p>
                </div>
                <Badge variant={e.status === "new" ? "default" : "muted"}>
                  {filterLabel[e.status]}
                </Badge>
              </div>
              <p className="flex flex-wrap items-center gap-x-3 text-sm">
                <span className="font-medium">{e.buyerName}</span>
                <a
                  className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
                  href={`tel:${e.phone}`}
                >
                  <Phone className="size-3.5" aria-hidden /> {e.phone}
                </a>
                <span className="text-muted-foreground">prefers {e.preferredContact}</span>
              </p>
              {e.message && <p className="text-sm text-muted-foreground">“{e.message}”</p>}
              {e.status !== "closed" && (
                <div className="flex gap-2">
                  {e.status === "new" && (
                    <Button
                      size="sm"
                      disabled={moving === e.id || !e.consentedAt}
                      onClick={() => markSent(e.id)}
                    >
                      Mark passed to showroom
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={moving === e.id}
                    onClick={() => close(e.id)}
                  >
                    Close
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {hasMore && (
        <div className="flex items-center gap-3 border-t px-5 py-4 sm:px-6">
          <Button size="sm" variant="outline" disabled={loadingMore} onClick={loadMore}>
            {loadingMore ? "Loading…" : "Load older enquiries"}
          </Button>
          {loadMoreFailed && (
            <p role="alert" className="text-sm text-destructive">
              Those didn’t load. Try again.
            </p>
          )}
        </div>
      )}
    </SectionCard>
  );
}
