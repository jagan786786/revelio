import { AdminPage } from "@/features/admin-shell";
import { OffersScreen } from "./components/offers-screen";

/** Admin: record showrooms' quotes, one by one or from a file, and fix recorded ones. */
export function AdminOffersPage() {
  return (
    <AdminPage
      title="Record showroom quotes"
      description="Each quote shows on the Showrooms page from its start date, ranked against the fair price."
      permission="offers:publish"
    >
      <OffersScreen />
    </AdminPage>
  );
}
