"use client";

import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { InboxView } from "./components/inbox-view";
import { useInbox } from "./hooks/use-inbox";

function InboxScreen() {
  const state = useInbox();
  if (!state.live) {
    return (
      <AccessDeniedCard title="Needs the FairQuote API">
        Connect the API (NEXT_PUBLIC_FAIRQUOTE_API_URL) to see enquiries.
      </AccessDeniedCard>
    );
  }
  return <InboxView state={state} />;
}

/** Admin: every buyer's enquiries, to pass on to showrooms. */
export function AdminEnquiriesPage() {
  return (
    <>
      <PageHeader
        title="Enquiry inbox"
        description="Buyers’ enquiries, with the contact details they agreed to share."
      />
      <RequirePermission
        permission="enquiries:manage"
        fallback={<AccessDeniedCard>The inbox needs an admin account.</AccessDeniedCard>}
      >
        <InboxScreen />
      </RequirePermission>
    </>
  );
}
