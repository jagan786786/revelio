"use client";

import { AdminPage } from "@/features/admin-shell";
import { InboxView } from "./components/inbox-view";
import { useInbox } from "./hooks/use-inbox";

function InboxScreen() {
  return <InboxView state={useInbox()} />;
}

/** Admin: every buyer's enquiries, to pass on to showrooms. */
export function AdminEnquiriesPage() {
  return (
    <AdminPage
      title="Enquiry inbox"
      description="Buyers’ enquiries, with the contact details they agreed to share."
      permission="enquiries:manage"
    >
      <InboxScreen />
    </AdminPage>
  );
}
