"use client";

import { FileX2 } from "lucide-react";
import dynamic from "next/dynamic";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import { useRetryKey } from "@/hooks/use-retry-key";
import { isLiveApi } from "@/services/fairquote";
import { MyPurchases } from "./components/my-purchases";
import { useStartingPoint } from "./hooks/use-starting-point";

/** With the form libraries, only for those who open it. */
const PurchaseForm = dynamic(() => import("./components/purchase-form"), {
  loading: () => <CardSkeleton label="Loading the form…" rows={6} />,
});

/** What this buyer paid in the end: only if they want to say, and until they take it back. */
export function PurchasesPage() {
  const { starting, close } = useStartingPoint();
  // Kept here, so that a form closed and opened again still sends the same purchase only once.
  const keyFor = useRetryKey();
  return (
    <>
      <PageHeader
        title="What I paid"
        description="Share the final price of your car, if you like. After a check it helps other buyers, without your name, and never mixed with quotes."
      />
      {isLiveApi() ? (
        <RequirePermission
          permission="purchase-reports:own"
          loading={<CardSkeleton label="Loading…" />}
        >
          {starting.status === "none" && <MyPurchases />}
          {starting.status === "loading" && <CardSkeleton label="Opening your quote…" rows={6} />}
          {starting.status === "failed" && (
            <EmptyState
              icon={FileX2}
              title="We can’t start from this quote"
              description={starting.message}
              action={<Button onClick={close}>What I paid</Button>}
            />
          )}
          {starting.status === "ready" && (
            <PurchaseForm
              key={JSON.stringify(starting.start.quote)}
              start={starting.start}
              keyFor={keyFor}
              onClose={close}
            />
          )}
        </RequirePermission>
      ) : (
        <NeedsLiveApi what="Sharing what you paid" />
      )}
    </>
  );
}
