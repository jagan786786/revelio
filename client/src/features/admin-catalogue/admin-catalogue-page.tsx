"use client";

import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { CarForm } from "./components/car-form";
import { ShowroomForm } from "./components/showroom-form";
import { ShowroomList } from "./components/showroom-list";
import { useCatalogue } from "./hooks/use-catalogue";

function CatalogueScreen() {
  const state = useCatalogue();
  if (!state.live) {
    return (
      <AccessDeniedCard title="Needs the FairQuote API">
        Connect the API (NEXT_PUBLIC_FAIRQUOTE_API_URL) to manage showrooms and cars.
      </AccessDeniedCard>
    );
  }
  return (
    <div className="space-y-6">
      {state.editing.mode !== "closed" && <ShowroomForm state={state} />}
      <ShowroomList state={state} />
      <CarForm state={state} />
    </div>
  );
}

/** Admin: showrooms and cars. */
export function AdminCataloguePage() {
  return (
    <>
      <PageHeader
        title="Showrooms and cars"
        description="Add and edit the showrooms buyers compare, and the cars we price."
      />
      <RequirePermission
        permission="catalogue:manage"
        fallback={
          <AccessDeniedCard>Managing the catalogue needs an admin account.</AccessDeniedCard>
        }
      >
        <CatalogueScreen />
      </RequirePermission>
    </>
  );
}
