"use client";

import { AdminPage } from "@/features/admin-shell";
import { CarForm } from "./components/car-form";
import { CarList } from "./components/car-list";
import { ImportCatalogue } from "./components/import-catalogue";
import { ShowroomForm } from "./components/showroom-form";
import { ShowroomList } from "./components/showroom-list";
import { useCatalogue } from "./hooks/use-catalogue";

function CatalogueScreen() {
  const state = useCatalogue();
  return (
    <>
      {state.editing.mode !== "closed" && <ShowroomForm state={state} />}
      <ShowroomList state={state} />
      <CarList />
      <CarForm state={state} />
      <ImportCatalogue />
    </>
  );
}

/** Admin: showrooms and cars. */
export function AdminCataloguePage() {
  return (
    <AdminPage
      title="Showrooms and cars"
      description="Add and edit the showrooms buyers compare, and the cars we price."
      permission="catalogue:manage"
    >
      <CatalogueScreen />
    </AdminPage>
  );
}
