"use client";

import { parseAsString, useQueryState } from "nuqs";

import { DealerPage } from "./components/dealer-page";
import { LeadList } from "./components/lead-list";

export function LeadsPage() {
  // From a notification: that one comes first.
  const [lead] = useQueryState("lead", parseAsString);
  return (
    <DealerPage
      title="Enquiries"
      description="Buyers who agreed that you contact them. Each look at a number is logged with your name."
    >
      {(workplace) => <LeadList workplace={workplace} first={lead} />}
    </DealerPage>
  );
}
