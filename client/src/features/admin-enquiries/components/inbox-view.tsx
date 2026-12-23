"use client";

import { Inbox } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import type { InboxState } from "../hooks/use-inbox";
import { filterLabel, INBOX_FILTERS } from "../lib/labels";
import { EnquiryItem } from "./enquiry-item";
import { SearchBox } from "./search-box";

/** The inbox (view): filter tabs or a search, and each enquiry with what to do next. */
export function InboxView({ state }: { state: InboxState }) {
  const { filter, setFilter, search, setSearch, enquiries, loading, failed, more } = state;

  return (
    <SectionCard
      icon={Inbox}
      title="Enquiries"
      description="Pass each one to its showroom, then mark it. Buyers are told at each step."
      bodyClassName="p-0 sm:p-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2 sm:px-6">
        <div role="tablist" aria-label="Filter by status" className="flex gap-1">
          {INBOX_FILTERS.map((option) => {
            const selected = search === "" && filter === option;
            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter(option)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium",
                  selected
                    ? "bg-accent text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {filterLabel[option]}
              </button>
            );
          })}
        </div>
        <SearchBox key={search} value={search} onSearch={setSearch} />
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
          description={
            search === "" ? "No enquiries with this status." : `No enquiry matches “${search}”.`
          }
        />
      )}
      {enquiries.length > 0 && (
        <ul className="divide-y">
          {enquiries.map((enquiry) => (
            <EnquiryItem key={enquiry.id} enquiry={enquiry} state={state} />
          ))}
        </ul>
      )}
      <LoadMore label="Load older enquiries" {...more} />
    </SectionCard>
  );
}
