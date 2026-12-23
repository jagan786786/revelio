import { AdminPage } from "@/features/admin-shell";
import { AreasScreen } from "./components/areas-screen";

/** Admin: the pincodes and RTOs we cover. */
export function AdminAreasPage() {
  return (
    <AdminPage
      title="Areas"
      description="Buyers can price a car, and showrooms can be added, only in these pincodes."
      permission="catalogue:manage"
    >
      <AreasScreen />
    </AdminPage>
  );
}
