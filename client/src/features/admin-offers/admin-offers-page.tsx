import { AdminPage } from "@/features/admin-shell";
import { OffersScreen } from "./components/offers-screen";

/** Admin: record showrooms' quotes, one by one or from a file, and fix recorded ones. */
export function AdminOffersPage() {
  return (
    <AdminPage
      title="Record showroom quotes"
      description="Buyers see a quote on the Showrooms page once a reviewer has compared it with its evidence and approved it."
      permission="offers:publish"
    >
      <OffersScreen />
    </AdminPage>
  );
}
