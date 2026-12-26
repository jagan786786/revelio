"use client";

import { Inbox, Loader2, RefreshCw } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import type { Enquiry } from "@/services/fairquote";
import { PurchaseQuestion } from "./purchase-question";
import { useMyEnquiries } from "../hooks/use-my-enquiries";

const statusLabel: Record<Enquiry["status"], { text: string; variant: "muted" | "success" }> = {
  new: { text: "Sent", variant: "muted" },
  sent: { text: "Delivered", variant: "success" },
  closed: { text: "Closed", variant: "muted" },
};

const sentOn = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function EnquiryList() {
  const { live, enquiries, loading, failed, retry } = useMyEnquiries();

  if (!live) {
    return (
      <p className="text-sm text-muted-foreground">
        This app is running on demo data, so enquiries can’t be sent yet.
      </p>
    );
  }
  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading your enquiries…
      </p>
    );
  }
  if (failed) {
    return (
      <EmptyState
        icon={RefreshCw}
        title="Your enquiries didn’t load"
        description="Please try again."
        action={<Button onClick={retry}>Try again</Button>}
      />
    );
  }
  if (enquiries.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="No enquiries yet"
        description="Open a showroom’s price details on the Showrooms page to contact it."
      />
    );
  }
  return (
    <ul className="divide-y">
      {enquiries.map((enquiry) => {
        const status = statusLabel[enquiry.status];
        return (
          <li key={enquiry.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{enquiry.showroomName}</p>
              <p className="text-sm text-muted-foreground">
                {enquiry.variantName} · {sentOn.format(new Date(enquiry.createdAt))} · ref{" "}
                {enquiry.id.slice(0, 8).toUpperCase()}
              </p>
              <PurchaseQuestion enquiry={enquiry} />
            </div>
            <Badge variant={status.variant}>{status.text}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

/** Settings tab: the enquiries this buyer has sent. */
export function MyEnquiries() {
  return (
    <SectionCard
      icon={Inbox}
      title="My enquiries"
      description="Showrooms you’ve contacted through FairQuote. Only you can see this list."
    >
      <RequirePermission
        permission="enquiries:read-own"
        fallback={<p className="text-sm text-muted-foreground">Sign in to see your enquiries.</p>}
      >
        <EnquiryList />
      </RequirePermission>
    </SectionCard>
  );
}
