"use client";

import { parseAsString, useQueryState } from "nuqs";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { isLiveApi } from "@/services/fairquote";
import { AskForm } from "./components/ask-form";
import { MyRequests } from "./components/my-requests";
import { RequestOffers } from "./components/request-offers";

/** Ask showrooms for a private price, and see what they said: the list, or (?request=…) one. */
export function QuoteRequestsPage() {
  const [request, open] = useQueryState("request", parseAsString.withOptions({ history: "push" }));
  return (
    <>
      <PageHeader
        title="Private offers"
        description="Ask up to five showrooms for their best price. They don’t learn who you are, or who else you asked. Only the one you choose gets your name and number."
      />
      {isLiveApi() ? (
        <RequirePermission
          permission="quote-requests:own"
          loading={<CardSkeleton label="Loading…" />}
        >
          {request ? (
            <RequestOffers key={request} id={request} onClose={() => void open(null)} />
          ) : (
            <div className="space-y-6">
              <AskForm onAsked={(id) => void open(id)} />
              <MyRequests onOpen={(id) => void open(id)} />
            </div>
          )}
        </RequirePermission>
      ) : (
        <NeedsLiveApi what="Asking showrooms" />
      )}
    </>
  );
}
