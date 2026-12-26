"use client";

import { parseAsString, useQueryState } from "nuqs";

import { DealerPage } from "./components/dealer-page";
import { RequestDetail } from "./components/request-detail";
import { RequestList } from "./components/request-list";

/** What buyers asked this branch: the list, or (?request=…) one of them. */
export function BranchRequestsPage() {
  const [request, open] = useQueryState("request", parseAsString.withOptions({ history: "push" }));
  return (
    <DealerPage
      title="Price requests"
      description="Buyers who want your best price. You learn who they are if they choose you."
    >
      {(workplace) =>
        request ? (
          <RequestDetail
            key={request}
            id={request}
            workplace={workplace}
            onClose={() => void open(null)}
          />
        ) : (
          <RequestList workplace={workplace} onOpen={(id) => void open(id)} />
        )
      }
    </DealerPage>
  );
}
